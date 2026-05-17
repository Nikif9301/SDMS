import random
import string
import uuid
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.conf import settings
from django.utils import timezone


def generate_otp():
    return "".join(random.choices(string.digits, k=6))


class User(AbstractUser):
    ROLE_ENGINEER = "engineer"
    ROLE_MANAGER = "manager"
    ROLE_ADMIN = "admin"
    ROLE_CHOICES = [
        (ROLE_ENGINEER, "Engineer"),
        (ROLE_MANAGER, "Manager"),
        (ROLE_ADMIN, "Admin"),
    ]

    email = models.EmailField(unique=True)
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default=ROLE_ENGINEER)

    @property
    def is_admin(self):
        return self.role == self.ROLE_ADMIN

    # MFA / OTP
    otp_code = models.CharField(max_length=6, blank=True, null=True)
    otp_expires_at = models.DateTimeField(blank=True, null=True)

    # Single active session — stores JTI of the currently valid access token
    active_jti = models.CharField(max_length=255, blank=True, null=True)

    # TOTP (authenticator app) 2FA
    totp_secret = models.CharField(max_length=64, blank=True, null=True)
    totp_enabled = models.BooleanField(default=False)

    # Skip MFA entirely (demo/test accounts only)
    skip_mfa = models.BooleanField(default=False)

    def set_otp(self):
        """Generate a fresh OTP valid for 10 minutes and return the plain code."""
        code = generate_otp()
        from django.contrib.auth.hashers import make_password
        self.otp_code = make_password(code)
        self.otp_expires_at = timezone.now() + timezone.timedelta(minutes=10)
        self.save(update_fields=["otp_code", "otp_expires_at"])
        return code

    def verify_otp(self, code):
        """Return True if code is valid and not expired."""
        from django.contrib.auth.hashers import check_password
        if not self.otp_code or not self.otp_expires_at:
            return False
        if timezone.now() > self.otp_expires_at:
            return False
        return check_password(code, self.otp_code)

    def clear_otp(self):
        self.otp_code = None
        self.otp_expires_at = None
        self.save(update_fields=["otp_code", "otp_expires_at"])

    def __str__(self):
        return self.email


CATEGORY_CHOICES = [
    ("design_spec", "Design Specification"),
    ("report", "Report"),
    ("contract", "Contract"),
    ("policy", "Policy"),
    ("manual", "Manual"),
    ("other", "Other"),
]


class Folder(models.Model):
    name = models.CharField(max_length=255)
    pin = models.CharField(max_length=128, blank=True, null=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="folders"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Document(models.Model):
    folder = models.ForeignKey(
        Folder,
        on_delete=models.CASCADE,
        related_name="documents"
    )
    title = models.CharField(max_length=255)
    file = models.FileField(upload_to="documents/")
    category = models.CharField(
        max_length=50,
        choices=CATEGORY_CHOICES,
        default="other"
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="documents"
    )
    uploaded_at = models.DateTimeField(auto_now_add=True)

    # Document reservation (checkout for editing)
    version = models.PositiveIntegerField(default=1)
    is_reserved = models.BooleanField(default=False)
    reserved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reserved_documents"
    )
    reserved_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return self.title


class DocumentVersion(models.Model):
    """Stores previous versions of a document. The Document model always holds the current version."""
    document = models.ForeignKey(
        Document, on_delete=models.CASCADE, related_name="versions"
    )
    version_number = models.PositiveIntegerField()
    file = models.FileField(upload_to="documents/versions/")
    title = models.CharField(max_length=255)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name="document_versions"
    )
    uploaded_at = models.DateTimeField(auto_now_add=True)
    note = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["-version_number"]

    def __str__(self):
        return f"{self.document.title} v{self.version_number}"


class DocumentComment(models.Model):
    document = models.ForeignKey(
        Document, on_delete=models.CASCADE, related_name="comments"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="comments"
    )
    content = models.TextField(max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.user.email} on '{self.document.title}'"


class AuditLog(models.Model):
    ACTION_CHOICES = [
        ("register", "User Registered"),
        ("login", "Login"),
        ("login_failed", "Login Failed"),
        ("mfa_request", "MFA Code Requested"),
        ("mfa_verified", "MFA Verified"),
        ("mfa_failed", "MFA Failed"),
        ("logout", "Logout"),
        ("upload", "Document Uploaded"),
        ("download", "Document Downloaded"),
        ("delete_doc", "Document Deleted"),
        ("create_folder", "Folder Created"),
        ("delete_folder", "Folder Deleted"),
        ("reserve", "Document Reserved"),
        ("release", "Document Released"),
        ("search", "Document Search"),
        ("rate_limited", "Rate Limited"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs"
    )
    # Keep email even if user is deleted
    user_email = models.EmailField(blank=True)
    action = models.CharField(max_length=50, choices=ACTION_CHOICES)
    document = models.ForeignKey(
        Document,
        on_delete=models.SET_NULL,
        null=True,
        blank=True
    )
    ip_address = models.CharField(max_length=45, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)
    details = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-timestamp"]

    def __str__(self):
        return f"{self.user_email} — {self.action} — {self.timestamp:%Y-%m-%d %H:%M}"


class FolderShare(models.Model):
    PERM_VIEW = "view"
    PERM_EDIT = "edit"
    PERMISSION_CHOICES = [
        (PERM_VIEW, "View"),
        (PERM_EDIT, "Edit"),
    ]

    folder = models.ForeignKey(
        Folder,
        on_delete=models.CASCADE,
        related_name="shares"
    )
    shared_with = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="shared_folders"
    )
    shared_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="created_shares"
    )
    permission = models.CharField(
        max_length=10,
        choices=PERMISSION_CHOICES,
        default=PERM_VIEW
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ["folder", "shared_with"]

    def __str__(self):
        return f"{self.folder.name} → {self.shared_with.email} ({self.permission})"


class PasswordResetToken(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="password_reset_tokens"
    )
    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    used = models.BooleanField(default=False)

    def is_valid(self):
        """Token is valid for 30 minutes and has not been used."""
        expires_at = self.created_at + timezone.timedelta(minutes=30)
        return not self.used and timezone.now() < expires_at

    def __str__(self):
        return f"Reset token for {self.user.email}"


def log_action(user, action, request=None, document=None, details=None):
    """Helper to create an audit log entry."""
    ip = ""
    if request:
        x_forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
        ip = x_forwarded.split(",")[0].strip() if x_forwarded else request.META.get("REMOTE_ADDR", "")

    AuditLog.objects.create(
        user=user if user and user.is_authenticated else None,
        user_email=user.email if user and user.is_authenticated else "",
        action=action,
        document=document,
        ip_address=ip,
        details=details or {},
    )
