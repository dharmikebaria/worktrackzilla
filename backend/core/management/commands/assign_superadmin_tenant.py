from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from core.models import Tenant, EmployeeProfile, EmployeeRole, Department

class Command(BaseCommand):
    help = "Assign superadmin to Demo Tenant and create EmployeeProfile"

    def handle(self, *args, **options):
        User = get_user_model()
        try:
            superadmin = User.objects.get(email="superadmin@platform.com")
        except User.DoesNotExist:
            self.stdout.write(self.style.ERROR("Superadmin not found"))
            return

        tenant = Tenant.objects.filter(domain="tenant.com").first() or Tenant.objects.first()
        if not tenant:
            self.stdout.write(self.style.ERROR("No tenant found"))
            return

        # Assign tenant to user
        superadmin.tenant = tenant
        superadmin.save()
        self.stdout.write(f"Assigned tenant {tenant.name} to superadmin")

        # Create/Update profile
        department, _ = Department.objects.get_or_create(tenant=tenant, name="Administration")
        
        profile, created = EmployeeProfile.objects.get_or_create(
            user=superadmin,
            defaults={
                "tenant": tenant,
                "department": department,
                "role": EmployeeRole.TENANT_ADMIN
            }
        )
        
        if not created:
            profile.tenant = tenant
            profile.role = EmployeeRole.TENANT_ADMIN
            profile.save()
            self.stdout.write("Updated superadmin profile")
        else:
            self.stdout.write("Created superadmin profile")
