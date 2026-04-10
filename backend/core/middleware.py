from typing import Optional

from django.http import HttpRequest

from .models import Tenant, EmployeeProfile


class TenantMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request: HttpRequest):
        request.tenant = self.get_tenant_for_request(request)
        return self.get_response(request)

    def get_tenant_for_request(self, request: HttpRequest) -> Optional[Tenant]:
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            return None

        # Check for EmployeeProfile
        try:
            profile = EmployeeProfile.objects.select_related("tenant").get(user=user)
            return profile.tenant
        except EmployeeProfile.DoesNotExist:
            pass
            
        # If super admin and no profile, they might be accessing tenant-less
        if getattr(user, "is_super_admin", False):
            return None
            
        return None

