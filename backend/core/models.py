from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models

from .managers import UserManager


class Tenant(models.Model):
    name = models.CharField(max_length=255)
    domain = models.CharField(max_length=255, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return self.name


class TenantSettings(models.Model):
    tenant = models.OneToOneField(Tenant, on_delete=models.CASCADE, related_name="settings")
    allow_employee_screenshots = models.BooleanField(default=True)
    screenshot_interval_seconds = models.PositiveIntegerField(default=300)
    idle_timeout_seconds = models.PositiveIntegerField(default=300)
    screenshot_visibility = models.CharField(max_length=32, default="metrics_only")
    data_retention_days = models.PositiveIntegerField(default=30)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


class Department(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="departments")
    name = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return f"{self.tenant_id}:{self.name}"


class User(AbstractUser):
    username = None
    email = models.EmailField(unique=True)
    tenant = models.ForeignKey(Tenant, on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    is_super_admin = models.BooleanField(default=False)
    
    # Invitation fields
    invitation_token = models.CharField(max_length=64, blank=True, null=True, unique=True)
    invitation_expiry = models.DateTimeField(blank=True, null=True)
    invitation_sent = models.BooleanField(default=False)
    
    # Soft delete
    deleted_at = models.DateTimeField(blank=True, null=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []


class EmployeeRole(models.TextChoices):
    TENANT_ADMIN = "TENANT_ADMIN"
    MANAGER = "MANAGER"
    HR = "HR"
    EMPLOYEE = "EMPLOYEE"


class EmployeeProfile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="employee_profile")
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="employees")
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True, related_name="employees")
    manager = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="managed_employees")
    role = models.CharField(max_length=32, choices=EmployeeRole.choices, default=EmployeeRole.EMPLOYEE)

    def __str__(self) -> str:
        return f"{self.tenant_id}:{self.user.email}"


class TimeLog(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="timelogs")
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name="timelogs")
    clock_in = models.DateTimeField()
    clock_out = models.DateTimeField(null=True, blank=True)
    active_seconds = models.PositiveIntegerField(default=0)
    idle_seconds = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)


class Screenshot(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="screenshots")
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name="screenshots")
    s3_key = models.CharField(max_length=512)
    captured_at = models.DateTimeField()
    is_idle = models.BooleanField(default=False)
    app_name = models.CharField(max_length=255, blank=True)
    window_title = models.CharField(max_length=512, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ScreenMatch(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="screen_matches")
    screenshot = models.ForeignKey(Screenshot, on_delete=models.CASCADE, related_name="matches")
    matched_screenshot = models.ForeignKey(Screenshot, on_delete=models.SET_NULL, null=True, blank=True, related_name="matched_by")
    similarity = models.DecimalField(max_digits=5, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)


class DailyReport(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="daily_reports")
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name="daily_reports")
    date = models.DateField()
    total_active_seconds = models.PositiveIntegerField(default=0)
    total_idle_seconds = models.PositiveIntegerField(default=0)
    summary = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("employee", "date")


class AuditLog(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_logs")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_logs")
    action = models.CharField(max_length=255)
    object_type = models.CharField(max_length=255, blank=True)
    object_id = models.CharField(max_length=255, blank=True)
    payload = models.JSONField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ExportJob(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="exports")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="exports")
    scope = models.CharField(max_length=32)
    export_format = models.CharField(max_length=16)
    params = models.JSONField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)


class AgentHeartbeat(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="agent_heartbeats")
    employee = models.OneToOneField(EmployeeProfile, on_delete=models.CASCADE, related_name="agent_heartbeat")
    last_seen_at = models.DateTimeField()
    idle_seconds = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)


class WebVisit(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="web_visits")
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name="web_visits")
    url = models.TextField()
    title = models.TextField(blank=True)
    visit_time = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)


class KeystrokeLog(models.Model):
    tenant = models.ForeignKey(Tenant, on_delete=models.CASCADE, related_name="keystroke_logs")
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name="keystroke_logs")
    window_title = models.CharField(max_length=512, blank=True)
    key_count = models.PositiveIntegerField(default=0)
    content = models.TextField(blank=True)
    captured_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
