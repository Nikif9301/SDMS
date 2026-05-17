from rest_framework.permissions import BasePermission


class IsAdmin(BasePermission):
    """Allow access only to users with the 'admin' role."""
    message = "Access restricted to system administrators."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "admin"
        )


class IsManager(BasePermission):
    """Allow access only to users with the 'manager' or 'admin' role."""
    message = "Access restricted to managers."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role in ("manager", "admin")
        )


class IsEngineer(BasePermission):
    """Allow access only to users with the 'engineer' role."""
    message = "Access restricted to engineers."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == "engineer"
        )
