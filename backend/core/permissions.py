from rest_framework.permissions import BasePermission

from .models import EmployeeRole


def get_user_role(user):
    if getattr(user, "is_super_admin", False):
        return "SUPER_ADMIN"
    profile = getattr(user, "employee_profile", None)
    if not profile:
        return None
    return profile.role


class IsSuperAdmin(BasePermission):
    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated and getattr(request.user, "is_super_admin", False))


class HasRole(BasePermission):
    allowed_roles: list[str] = []

    def has_permission(self, request, view) -> bool:
        if not request.user or not request.user.is_authenticated:
            return False
        if getattr(request.user, "is_super_admin", False):
            return True
        role = get_user_role(request.user)
        if role is None:
            return False
        return role in self.allowed_roles


class IsTenantAdmin(HasRole):
    allowed_roles = [EmployeeRole.TENANT_ADMIN]


class IsManager(HasRole):
    allowed_roles = [EmployeeRole.MANAGER]


class IsHR(HasRole):
    allowed_roles = [EmployeeRole.HR]


class IsEmployee(HasRole):
    allowed_roles = [EmployeeRole.EMPLOYEE]

