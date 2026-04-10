from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from django.utils import timezone

from core.models import Tenant, Department, EmployeeProfile, EmployeeRole, TimeLog, TenantSettings


class Command(BaseCommand):
    def handle(self, *args, **options):
        User = get_user_model()
        super_admin_email = "superadmin@platform.com"
        if not User.objects.filter(email=super_admin_email).exists():
            User.objects.create_superuser(
                email=super_admin_email,
                password="Passw0rd!",
                is_super_admin=True,
            )

        tenant, _ = Tenant.objects.get_or_create(name="Demo Tenant", domain="tenant.com")
        TenantSettings.objects.get_or_create(tenant=tenant)

        department, _ = Department.objects.get_or_create(tenant=tenant, name="Engineering")

        admin_email = "admin@tenant.com"
        manager_email = "manager@tenant.com"
        employee_email = "employee@tenant.com"

        admin_user, _ = User.objects.get_or_create(email=admin_email, tenant=tenant)
        if not admin_user.has_usable_password():
            admin_user.set_password("Passw0rd!")
            admin_user.save()

        manager_user, _ = User.objects.get_or_create(email=manager_email, tenant=tenant)
        if not manager_user.has_usable_password():
            manager_user.set_password("Passw0rd!")
            manager_user.save()

        employee_user, _ = User.objects.get_or_create(email=employee_email, tenant=tenant)
        if not employee_user.has_usable_password():
            employee_user.set_password("Passw0rd!")
            employee_user.save()

        admin_profile, _ = EmployeeProfile.objects.get_or_create(
            user=admin_user,
            tenant=tenant,
            defaults={"department": department, "role": EmployeeRole.TENANT_ADMIN},
        )
        manager_profile, _ = EmployeeProfile.objects.get_or_create(
            user=manager_user,
            tenant=tenant,
            defaults={"department": department, "role": EmployeeRole.MANAGER},
        )
        employee_profile, _ = EmployeeProfile.objects.get_or_create(
            user=employee_user,
            tenant=tenant,
            defaults={"department": department, "manager": manager_profile, "role": EmployeeRole.EMPLOYEE},
        )

        team_names = ["iris", "sophie", "shawn", "ashley", "mika"]
        for name in team_names:
            email = f"{name}@tenant.com"
            user_obj, _ = User.objects.get_or_create(email=email, tenant=tenant)
            if not user_obj.has_usable_password():
                user_obj.set_password("Passw0rd!")
                user_obj.save()
            EmployeeProfile.objects.get_or_create(
                user=user_obj,
                tenant=tenant,
                defaults={"department": department, "manager": manager_profile, "role": EmployeeRole.EMPLOYEE},
            )

        now = timezone.now()
        TimeLog.objects.get_or_create(
            tenant=tenant,
            employee=employee_profile,
            clock_in=now.replace(hour=9, minute=0, second=0, microsecond=0),
            defaults={
                "clock_out": now.replace(hour=17, minute=0, second=0, microsecond=0),
                "active_seconds": 7 * 60 * 60,
                "idle_seconds": 1 * 60 * 60,
            },
        )
