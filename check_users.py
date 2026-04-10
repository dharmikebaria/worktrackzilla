import os
import django
import sys

sys.path.append('c:/Users/Admin/Desktop/dharmik/moniter/backend')
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from django.contrib.auth import get_user_model
User = get_user_model()

print("Users:")
for u in User.objects.all():
    role = "N/A"
    try:
        from core.models import EmployeeProfile
        profile = EmployeeProfile.objects.get(user=u)
        role = profile.role
    except Exception:
        pass
    print(f"- {u.email} (active={u.is_active}, super={u.is_super_admin}, role={role})")
    if u.email == "superadmin@platform.com":
        u.is_active = True
        u.set_password("Passw0rd!")
        u.save()
        print("  Reset superadmin password to Passw0rd! and Activated")
    if u.email == "admin@tenant.com":
        u.is_active = True
        u.deleted_at = None
        u.set_password("Passw0rd!")
        u.save()
        print("  Reset admin@tenant.com password to Passw0rd!, Activated, and Undeleted")
