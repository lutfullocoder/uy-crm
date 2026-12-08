from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.accounts.models import Role


class IsRop(BasePermission):
    """Faqat ROP (boshqaruvchi)."""

    message = "Bu amal faqat ROP uchun."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == Role.ROP)


class IsRopOrReadOnly(BasePermission):
    """O'qish — hamma kirgan xodim, o'zgartirish — faqat ROP."""

    message = "O'zgartirish faqat ROP uchun."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        return request.method in SAFE_METHODS or request.user.role == Role.ROP
