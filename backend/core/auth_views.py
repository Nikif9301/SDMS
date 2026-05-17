"""
Authentication views:
  POST /api/auth/register/        — create account
  POST /api/auth/login/           — step 1: validate credentials, send OTP
  POST /api/auth/verify-otp/      — step 2: verify OTP, issue JWT
  POST /api/auth/resend-otp/      — resend OTP
  POST /api/auth/logout/          — invalidate active session
"""

from django.contrib.auth import get_user_model
from django.core.mail import send_mail
from django.conf import settings as django_settings

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from rest_framework_simplejwt.tokens import RefreshToken

from .models import log_action, PasswordResetToken

User = get_user_model()

# ──────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────

def _send_otp_email(user, code):
    send_mail(
        subject="FilePilot — Your login OTP",
        message=(
            f"Hello {user.first_name or user.email},\n\n"
            f"Your one-time login code is:\n\n  {code}\n\n"
            "This code expires in 10 minutes.\n"
            "If you did not request this, please ignore this email."
        ),
        from_email=django_settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )


def _issue_tokens(user):
    """Issue JWT tokens and record the JTI for single-session enforcement."""
    refresh = RefreshToken.for_user(user)
    access = refresh.access_token
    jti = str(access["jti"])
    user.active_jti = jti
    user.save(update_fields=["active_jti"])
    return str(refresh), str(access)


# ──────────────────────────────────────────
# Views
# ──────────────────────────────────────────

@api_view(["POST"])
@permission_classes([AllowAny])
def register(request):
    email = request.data.get("email", "").strip().lower()
    password = request.data.get("password", "")
    first_name = request.data.get("first_name", "").strip()
    last_name = request.data.get("last_name", "").strip()
    role = request.data.get("role", User.ROLE_ENGINEER)

    if not email or not password:
        return Response({"error": "Email and password are required."}, status=400)

    if len(password) < 8:
        return Response({"error": "Password must be at least 8 characters."}, status=400)

    if role not in (User.ROLE_ENGINEER, User.ROLE_MANAGER):
        return Response({"error": "Invalid role."}, status=400)

    if User.objects.filter(email__iexact=email).exists():
        return Response({"error": "An account with this email already exists."}, status=400)

    user = User.objects.create_user(
        username=email,
        email=email,
        password=password,
        first_name=first_name,
        last_name=last_name,
        role=role,
    )

    log_action(user, "register", request=request, details={"email": email, "role": role})

    return Response(
        {"message": "Account created. Please log in and complete MFA verification."},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    """Step 1 — validate credentials and dispatch OTP."""
    email = request.data.get("email", "").strip().lower()
    password = request.data.get("password", "")

    try:
        user = User.objects.get(email__iexact=email)
    except User.DoesNotExist:
        log_action(None, "login_failed", request=request, details={"email": email})
        return Response({"error": "Invalid email or password."}, status=401)

    if not user.is_active:
        log_action(user, "login_failed", request=request, details={"reason": "inactive"})
        return Response({"error": "This account has been disabled."}, status=403)

    if not user.check_password(password):
        log_action(user, "login_failed", request=request, details={"email": email})
        return Response({"error": "Invalid email or password."}, status=401)

    # Demo/test accounts — bypass MFA entirely
    if user.skip_mfa:
        refresh_token, access_token = _issue_tokens(user)
        log_action(user, "login", request=request)
        return Response({
            "access": access_token,
            "refresh": refresh_token,
            "user": {
                "id": user.id,
                "email": user.email,
                "first_name": user.first_name,
                "last_name": user.last_name,
                "role": user.role,
            },
        })

    # If TOTP is enabled, skip email — user will enter code from their app
    if user.totp_enabled:
        log_action(user, "mfa_request", request=request)
        return Response({
            "mfa_required": True,
            "totp": True,
            "user_id": user.id,
            "message": "Enter the 6-digit code from your authenticator app.",
        })

    # Credentials valid — generate and email OTP
    code = user.set_otp()
    try:
        _send_otp_email(user, code)
    except Exception as e:
        return Response({"error": f"Failed to send OTP email: {e}"}, status=500)

    log_action(user, "mfa_request", request=request)

    return Response({
        "mfa_required": True,
        "totp": False,
        "user_id": user.id,
        "message": "A 6-digit OTP has been sent to your email.",
    })


@api_view(["POST"])
@permission_classes([AllowAny])
def verify_otp_login(request):
    """Step 2 — verify OTP and issue JWT tokens."""
    user_id = request.data.get("user_id")
    code = request.data.get("otp", "").strip()

    if not user_id or not code:
        return Response({"error": "user_id and otp are required."}, status=400)

    try:
        user = User.objects.get(id=user_id)
    except User.DoesNotExist:
        return Response({"error": "Invalid request."}, status=400)

    if user.totp_enabled:
        import pyotp
        totp = pyotp.TOTP(user.totp_secret)
        if not totp.verify(code, valid_window=1):
            log_action(user, "mfa_failed", request=request)
            return Response({"error": "Invalid authenticator code."}, status=401)
    else:
        if not user.verify_otp(code):
            log_action(user, "mfa_failed", request=request)
            return Response({"error": "Invalid or expired OTP."}, status=401)
        user.clear_otp()
    refresh_token, access_token = _issue_tokens(user)

    log_action(user, "mfa_verified", request=request)
    log_action(user, "login", request=request)

    return Response({
        "access": access_token,
        "refresh": refresh_token,
        "user": {
            "id": user.id,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role,
        },
    })


@api_view(["POST"])
@permission_classes([AllowAny])
def resend_otp(request):
    user_id = request.data.get("user_id")
    if not user_id:
        return Response({"error": "user_id is required."}, status=400)

    try:
        user = User.objects.get(id=user_id)
    except User.DoesNotExist:
        return Response({"error": "Invalid request."}, status=400)

    code = user.set_otp()
    try:
        _send_otp_email(user, code)
    except Exception as e:
        return Response({"error": f"Failed to send OTP email: {e}"}, status=500)

    log_action(user, "mfa_request", request=request, details={"resend": True})

    return Response({"message": "A new OTP has been sent to your email."})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout(request):
    user = request.user
    user.active_jti = None
    user.save(update_fields=["active_jti"])
    log_action(user, "logout", request=request)
    return Response({"message": "Logged out successfully."})


# ──────────────────────────────────────────
# Password Reset
# ──────────────────────────────────────────

@api_view(["POST"])
@permission_classes([AllowAny])
def forgot_password(request):
    """
    Accept an email address, create a reset token, and email a link.
    Always returns 200 to avoid leaking which emails are registered.
    """
    email = request.data.get("email", "").strip().lower()
    if not email:
        return Response({"error": "Email is required."}, status=400)

    try:
        user = User.objects.get(email__iexact=email)
        # Invalidate any existing unused tokens for this user
        PasswordResetToken.objects.filter(user=user, used=False).delete()
        token = PasswordResetToken.objects.create(user=user)
        token_str_val = str(token.token)

        frontend_url = django_settings.FRONTEND_URL.rstrip("/")
        reset_link = f"{frontend_url}/reset-password?token={token_str_val}"

        # In development, print the token and link clearly to the terminal
        # so it can be copied without email encoding artefacts.
        if django_settings.DEBUG:
            print("\n" + "=" * 60)
            print("PASSWORD RESET (dev mode)")
            print(f"  User   : {user.email}")
            print(f"  Token  : {token_str_val}")
            print(f"  Link   : {reset_link}")
            print("=" * 60 + "\n")

        # Build the email body using only plain ASCII to prevent
        # quoted-printable encoding from mangling the URL.
        body = (
            "Hello {name},\n\n"
            "We received a request to reset your FilePilot password.\n\n"
            "Reset link (valid for 30 minutes):\n"
            "{link}\n\n"
            "If you did not request this, you can safely ignore this email.\n"
        ).format(
            name=user.first_name or user.email,
            link=reset_link,
        )

        send_mail(
            subject="FilePilot - Password Reset Request",
            message=body,
            from_email=django_settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=True,
        )
    except User.DoesNotExist:
        pass  # Do not reveal whether the email exists

    return Response({
        "message": "If that email is registered, a reset link has been sent."
    })


@api_view(["POST"])
@permission_classes([AllowAny])
def reset_password(request):
    """Validate the token and set the new password."""
    import quopri
    raw = request.data.get("token", "")
    # Strip whitespace and decode any quoted-printable artefacts
    # (e.g. "=3D" -> "=", trailing "=" soft-wrap markers) that
    # can appear when the reset link is copied from a console email.
    try:
        token_str = quopri.decodestring(raw.encode()).decode().strip()
    except Exception:
        token_str = raw.strip()
    new_password = request.data.get("password", "")

    if not token_str or not new_password:
        return Response({"error": "Token and new password are required."}, status=400)

    if len(new_password) < 8:
        return Response({"error": "Password must be at least 8 characters."}, status=400)

    try:
        token = PasswordResetToken.objects.select_related("user").get(token=token_str)
    except (PasswordResetToken.DoesNotExist, ValueError):
        return Response({"error": "Invalid or expired reset link."}, status=400)

    if not token.is_valid():
        return Response({"error": "This reset link has expired. Please request a new one."}, status=400)

    user = token.user
    user.set_password(new_password)
    # Invalidate current JWT session so old tokens can't be used
    user.active_jti = None
    user.save(update_fields=["password", "active_jti"])

    token.used = True
    token.save(update_fields=["used"])

    log_action(user, "login", request=request, details={"method": "password_reset"})

    return Response({"message": "Password updated successfully. You can now log in."})
