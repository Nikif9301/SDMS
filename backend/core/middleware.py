"""
Rate limiting middleware using Django's cache framework.

Rules:
  - Login endpoint:    max 5 attempts per 15 minutes per IP
  - OTP endpoint:      max 5 attempts per 10 minutes per IP
  - Upload endpoint:   max 20 uploads per hour per authenticated user
  - General API:       max 300 requests per minute per IP
"""

import json
from django.core.cache import cache
from django.http import JsonResponse
from django.utils import timezone


def _get_ip(request):
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    return forwarded.split(",")[0].strip() if forwarded else request.META.get("REMOTE_ADDR", "unknown")


def _is_limited(cache_key, max_calls, window_seconds):
    """
    Increment counter for cache_key. Return True if limit exceeded.
    """
    count = cache.get(cache_key, 0)
    if count >= max_calls:
        return True
    # First hit — set with TTL; subsequent hits — just increment
    if count == 0:
        cache.set(cache_key, 1, timeout=window_seconds)
    else:
        cache.incr(cache_key)
    return False


class RateLimitMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        path = request.path
        method = request.method
        ip = _get_ip(request)

        # ── Login: 5 attempts / 15 min per IP ──────────────────────────────
        if path == "/api/auth/login/" and method == "POST":
            key = f"rl:login:{ip}"
            if _is_limited(key, max_calls=5, window_seconds=900):
                _log_rate_limit(request, "login", ip)
                return _too_many(
                    "Too many login attempts. Please wait 15 minutes before trying again."
                )

        # ── OTP verify: 5 attempts / 10 min per IP ─────────────────────────
        elif path == "/api/auth/verify-otp/" and method == "POST":
            key = f"rl:otp:{ip}"
            if _is_limited(key, max_calls=5, window_seconds=600):
                _log_rate_limit(request, "otp", ip)
                return _too_many(
                    "Too many OTP attempts. Please wait before trying again."
                )

        # ── Document upload: 20 / hour per user ────────────────────────────
        elif path == "/api/documents/" and method == "POST":
            user = getattr(request, "user", None)
            if user and user.is_authenticated:
                key = f"rl:upload:{user.id}"
                if _is_limited(key, max_calls=20, window_seconds=3600):
                    _log_rate_limit(request, "upload", ip)
                    return _too_many(
                        "Upload limit reached. You can upload up to 20 files per hour."
                    )

        # ── General API: 300 req / min per IP ──────────────────────────────
        elif path.startswith("/api/"):
            key = f"rl:general:{ip}"
            if _is_limited(key, max_calls=300, window_seconds=60):
                _log_rate_limit(request, "general", ip)
                return _too_many("Too many requests. Please slow down.")

        return self.get_response(request)


def _too_many(message):
    return JsonResponse({"error": message}, status=429)


def _log_rate_limit(request, limit_type, ip):
    """Best-effort audit log for rate-limit events (no DB dependency required)."""
    try:
        from .models import AuditLog
        AuditLog.objects.create(
            action="rate_limited",
            ip_address=ip,
            details={"type": limit_type, "path": request.path},
        )
    except Exception:
        pass
