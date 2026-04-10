import os
import django
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from django.test import RequestFactory
from rest_framework.test import APIClient
from core.models import User, Tenant, EmployeeProfile
from core.views import EmployeeViewSet, RoleViewSet
from django.core import mail
from django.contrib.auth import get_user_model

User = get_user_model()

def run_test():
    print("Setting up test...")
    # Setup Tenant and Admin
    tenant, _ = Tenant.objects.get_or_create(name="Test Tenant")
    admin_user, _ = User.objects.get_or_create(email="admin@test.com", tenant=tenant)
    if not admin_user.password:
        admin_user.set_password("pass")
        admin_user.save()
    
    admin_profile, _ = EmployeeProfile.objects.get_or_create(
        user=admin_user, 
        tenant=tenant, 
        defaults={"role": "TENANT_ADMIN"}
    )
    
    client = APIClient()
    client.force_authenticate(user=admin_user)
    
    # Test Roles
    print("Testing Roles endpoint...")
    response = client.get("/api/roles/")
    if response.status_code == 200:
        print(f"Roles: {response.json()}")
    else:
        print(f"Roles failed: {response.status_code}")
    
    # Test Create User (and Invitation)
    print("Testing User Creation...")
    import uuid
    email = f"newuser_{uuid.uuid4().hex[:8]}@test.com"
    new_user_data = {
        "user": {
            "email": email,
            "first_name": "New",
            "last_name": "User",
        },
        "role": "EMPLOYEE"
    }
    
    response = client.post("/api/employees/", new_user_data, format="json")
    
    print(f"Create response: {response.status_code}")
    if response.status_code == 201:
        print("User created.")
        user = User.objects.get(email=email)
        token = user.invitation_token
        print(f"Invitation Token: {token}")
        print(f"Invitation Sent: {user.invitation_sent}")
        
        # Test Accept Invite
        print("Testing Accept Invite...")
        # Logout first or use a new client? AuthViewSet uses AllowAny for accept_invite
        anon_client = APIClient()
        accept_data = {
            "token": token,
            "password": "NewPassword123!"
        }
        response = anon_client.post("/api/auth/accept-invite/", accept_data)
        print(f"Accept Invite response: {response.status_code}")
        if response.status_code == 200:
            print("Invite accepted. Tokens received.")
            user.refresh_from_db()
            print(f"Token cleared: {user.invitation_token is None}")
            print(f"User active: {user.is_active}")
        else:
            print(f"Accept invite failed: {response.data}")

    else:
        print(f"Create failed: {response.data}")

    # Test List (Pagination and Search)
    print("Testing Pagination and Search...")
    response = client.get(f"/api/employees/?search={email.split('@')[0]}")
    if response.status_code == 200:
        data = response.json()
        if 'results' in data:
            print(f"Pagination active. Count: {data['count']}")
            print(f"Results: {len(data['results'])}")
        else:
            print("Pagination NOT active (unexpected response format).")
    else:
        print(f"Search failed: {response.status_code}")

    # Test Soft Delete
    if response.status_code == 200:
        results = response.data.get('results', []) if 'results' in response.data else response.data
        if len(results) > 0:
            emp_id = results[0]['id']
            
            # Test Toggle Status
            print(f"Testing Status Toggle for employee {emp_id}...")
            response = client.patch(f"/api/employees/{emp_id}/toggle-status/")
            print(f"Toggle response: {response.status_code}")
            if response.status_code == 200:
                print(f"New status: {response.data.get('is_active')}")
                # Toggle back
                client.patch(f"/api/employees/{emp_id}/toggle-status/")
            else:
                print(f"Toggle failed: {response.data}")

            print(f"Deleting employee {emp_id}...")
            response = client.delete(f"/api/employees/{emp_id}/")
            print(f"Delete response: {response.status_code}")
            
            # Verify Soft Delete
            user.refresh_from_db()
            print(f"User deleted_at: {user.deleted_at}")
            print(f"User is_active: {user.is_active}")
            
            # Verify excluded from list
            response = client.get(f"/api/employees/?search={email.split('@')[0]}")
            count = response.data['count'] if 'results' in response.data else len(response.data)
            print(f"Count after delete: {count} (Should be 0)")

    # Test Audit Logs
    print("Testing Audit Logs...")
    from core.models import AuditLog
    # There should be logs for create, toggle, delete
    logs = AuditLog.objects.filter(object_id=str(emp_id), object_type="EmployeeProfile").count()
    print(f"Audit Logs count for employee: {logs} (Expected >= 3)")
    
    # Test Departments
    print("Testing Departments...")
    dept_data = {"name": "Engineering"}
    response = client.post("/api/departments/", dept_data)
    if response.status_code == 201:
        print("Department created.")
        dept_id = response.data['id']
        # List
        response = client.get("/api/departments/")
        print(f"Departments count: {len(response.data.get('results', [])) if 'results' in response.data else len(response.data)}")
    else:
        print(f"Department creation failed: {response.data}")
        print(f"User deleted_at: {user.deleted_at}")
        print(f"User is_active: {user.is_active}")
        
        # Verify List excludes it
        response = client.get("/api/employees/?search=newuser")
        count = len(response.data.get('results', [])) if 'results' in response.data else len(response.data)
        print(f"Search count after delete: {count}")

if __name__ == "__main__":
    # We need to ensure TenantMiddleware logic works or manually set tenant.
    # Reading middleware.py would help.
    try:
        run_test()
    except Exception as e:
        print(f"Error: {e}")

