from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import (
    AuthViewSet,
    MeViewSet,
    TenantViewSet,
    DepartmentViewSet,
    EmployeeViewSet,
    TimeLogViewSet,
    ScreenshotViewSet,
    DailyReportViewSet,
    ExportViewSet,
    ReportsViewSet,
    ManagerViewSet,
    DashboardViewSet,
    AppViewSet,
    AgentViewSet,
    RoleViewSet,
    AuditLogViewSet,
    WebVisitViewSet,
    KeystrokeLogViewSet,
)

router = DefaultRouter()
router.register("auth", AuthViewSet, basename="auth")
router.register("me", MeViewSet, basename="me")
router.register("roles", RoleViewSet, basename="role")
router.register("tenants", TenantViewSet, basename="tenant")
router.register("departments", DepartmentViewSet, basename="department")
router.register("employees", EmployeeViewSet, basename="employee")
router.register("users", EmployeeViewSet, basename="user")
router.register("timelogs", TimeLogViewSet, basename="timelog")
router.register("screenshots", ScreenshotViewSet, basename="screenshot")
router.register("daily-reports", DailyReportViewSet, basename="daily-report")
router.register("exports", ExportViewSet, basename="export")
router.register("reports", ReportsViewSet, basename="reports")
router.register("dashboard", DashboardViewSet, basename="dashboard")
router.register("manager", ManagerViewSet, basename="manager")
router.register("app", AppViewSet, basename="app")
router.register("agent", AgentViewSet, basename="agent")
router.register("audit-logs", AuditLogViewSet, basename="audit-log")
router.register("web-visits", WebVisitViewSet, basename="web-visit")
router.register("keystrokes", KeystrokeLogViewSet, basename="keystroke")

urlpatterns = [
    path("", include(router.urls)),
]
