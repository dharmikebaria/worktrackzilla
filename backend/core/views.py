from django.conf import settings
from django.contrib.auth import login, logout
from django.core.cache import cache
from django.db.models import Sum, Min, Max, Count, Q
from django.http import HttpResponse, StreamingHttpResponse
from django.utils import timezone
from rest_framework import status, viewsets, mixins
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken
from datetime import date, timedelta
import csv
from io import StringIO, BytesIO

from .models import Tenant, Department, EmployeeProfile, TimeLog, Screenshot, DailyReport, TenantSettings, ExportJob, AgentHeartbeat, AuditLog, WebVisit, KeystrokeLog, ScreenMatch
from .permissions import IsSuperAdmin, IsTenantAdmin, IsManager, IsEmployee
from .audit import log_action
from .serializers import (
    TenantSerializer,
    DepartmentSerializer,
    EmployeeProfileSerializer,
    TimeLogSerializer,
    ScreenshotSerializer,
    DailyReportSerializer,
    LoginSerializer,
    MeSerializer,
    CookieTokenObtainPairSerializer,
    AuditLogSerializer,
    WebVisitSerializer,
    KeystrokeLogSerializer,
)
from .storage import build_screenshot_key, generate_presigned_put_url, generate_presigned_get_url
from .utils import send_login_link_email
from .models import EmployeeRole


class RoleViewSet(viewsets.ViewSet):
    permission_classes = [IsTenantAdmin | IsManager | IsEmployee]

    def list(self, request):
        # Only expose the 3 requested roles: Super Admin (TENANT_ADMIN), Manager, and User (EMPLOYEE)
        roles = [
            {"value": "TENANT_ADMIN", "label": "Super Admin"},
            {"value": "MANAGER", "label": "Manager"},
            {"value": "EMPLOYEE", "label": "User"},
        ]
        return Response(roles)


class TenantScopedViewSet(viewsets.ModelViewSet):
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not getattr(request, "tenant", None) and request.user.is_authenticated:
            try:
                # Use local import to avoid circular dependency if any
                from .models import EmployeeProfile
                profile = EmployeeProfile.objects.select_related("tenant").get(user=request.user)
                request.tenant = profile.tenant
            except EmployeeProfile.DoesNotExist:
                if getattr(request.user, "is_super_admin", False):
                    return
                pass

    def get_queryset(self):
        qs = super().get_queryset()
        if getattr(self.request.user, "is_super_admin", False) and not getattr(self.request, "tenant", None):
            return qs
        tenant = getattr(self.request, "tenant", None)
        if not tenant:
            return qs.none()
        return qs.filter(tenant=tenant)

    def perform_create(self, serializer):
        tenant = getattr(self.request, "tenant", None)
        if not tenant:
            raise PermissionDenied("Missing tenant")
        instance = serializer.save(tenant=tenant)
        log_action(tenant=tenant, actor=self.request.user, action="create", obj=instance)

    def perform_update(self, serializer):
        instance = serializer.save()
        log_action(tenant=getattr(self.request, "tenant", None), actor=self.request.user, action="update", obj=instance)

    def perform_destroy(self, instance):
        if instance.user.id == self.request.user.id:
            raise PermissionDenied("You cannot delete your own account.")
        tenant = getattr(self.request, "tenant", None)
        log_action(tenant=tenant, actor=self.request.user, action="delete", obj=instance)
        instance.delete()


class AuthViewSet(viewsets.ViewSet):
    permission_classes = [AllowAny]
    throttle_scope = "login"

    def create(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        token_serializer = CookieTokenObtainPairSerializer(data={"email": user.email, "password": request.data.get("password")})
        token_serializer.is_valid(raise_exception=True)
        access = token_serializer.validated_data["access"]
        refresh = token_serializer.validated_data["refresh"]
        login(request, user)
        response = Response(
            {
                "user": MeSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        response.set_cookie(
            key=getattr(settings, "JWT_ACCESS_COOKIE_NAME", "access"),
            value=str(access),
            httponly=True,
            samesite="Lax",
            secure=False,
        )
        response.set_cookie(
            key=getattr(settings, "JWT_REFRESH_COOKIE_NAME", "refresh"),
            value=str(refresh),
            httponly=True,
            samesite="Lax",
            secure=False,
        )
        return response

    @action(detail=False, methods=["post"], permission_classes=[AllowAny])
    def refresh(self, request):
        refresh_cookie = request.COOKIES.get(getattr(settings, "JWT_REFRESH_COOKIE_NAME", "refresh"))
        if not refresh_cookie:
            return Response({"detail": "Missing refresh token"}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            refresh = RefreshToken(refresh_cookie)
        except Exception:
            return Response({"detail": "Invalid refresh token"}, status=status.HTTP_401_UNAUTHORIZED)
        access = str(refresh.access_token)
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.set_cookie(
            key=getattr(settings, "JWT_ACCESS_COOKIE_NAME", "access"),
            value=access,
            httponly=True,
            samesite="Lax",
            secure=False,
        )
        return response

    @action(detail=False, methods=["post"])
    def logout(self, request):
        logout(request)
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.delete_cookie("access")
        response.delete_cookie("refresh")
        return response

    @action(detail=False, methods=["post"], url_path="accept-invite", permission_classes=[AllowAny])
    def accept_invite(self, request):
        token = request.data.get("token")
        password = request.data.get("password")
        
        if not token or not password:
            return Response({"detail": "Token and password are required."}, status=status.HTTP_400_BAD_REQUEST)
            
        try:
            # Import here to avoid potential circular import if any
            from .models import User
            user = User.objects.get(invitation_token=token)
        except User.DoesNotExist:
            return Response({"detail": "Invalid token."}, status=status.HTTP_400_BAD_REQUEST)
            
        if user.invitation_expiry and user.invitation_expiry < timezone.now():
            return Response({"detail": "Token expired."}, status=status.HTTP_400_BAD_REQUEST)
            
        user.set_password(password)
        user.invitation_token = None
        user.invitation_expiry = None
        user.is_active = True # Ensure active
        user.save()
        
        # Log in the user directly
        login(request, user)
        
        # Generate tokens
        token_serializer = CookieTokenObtainPairSerializer(data={"email": user.email, "password": password})
        if token_serializer.is_valid():
            access = token_serializer.validated_data["access"]
            refresh = token_serializer.validated_data["refresh"]
            
            response = Response(
                {
                    "user": MeSerializer(user).data,
                    "message": "Invitation accepted successfully."
                },
                status=status.HTTP_200_OK,
            )
            response.set_cookie(
                key=getattr(settings, "JWT_ACCESS_COOKIE_NAME", "access"),
                value=str(access),
                httponly=True,
                samesite="Lax",
                secure=False,
            )
            response.set_cookie(
                key=getattr(settings, "JWT_REFRESH_COOKIE_NAME", "refresh"),
                value=str(refresh),
                httponly=True,
                samesite="Lax",
                secure=False,
            )
            return response
            
        return Response({"detail": "Failed to generate tokens."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class MeViewSet(viewsets.ViewSet):
    def list(self, request):
        serializer = MeSerializer(request.user)
        return Response(serializer.data)


class TenantViewSet(viewsets.ModelViewSet):
    queryset = Tenant.objects.all()
    serializer_class = TenantSerializer
    permission_classes = [IsSuperAdmin]


class DepartmentViewSet(TenantScopedViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_classes = [IsTenantAdmin]
    pagination_class = None


class EmployeeViewSet(TenantScopedViewSet):
    queryset = EmployeeProfile.objects.select_related("user", "department", "manager")
    serializer_class = EmployeeProfileSerializer
    permission_classes = [IsSuperAdmin | IsTenantAdmin | IsManager | IsEmployee]
    pagination_class = None
    ordering_fields = ["id", "user__first_name", "user__last_name", "user__email", "role"]

    def get_queryset(self):
        qs = super().get_queryset()
        qs = qs.filter(user__deleted_at__isnull=True)
        
        user = self.request.user
        if getattr(user, "is_super_admin", False):
            pass
        else:
            role = getattr(user.employee_profile, "role", None) if hasattr(user, "employee_profile") else None
            if role == "MANAGER":
                qs = qs.filter(manager=user.employee_profile)
            if role == "EMPLOYEE":
                qs = qs.filter(user=user)
        
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(user__email__icontains=search) | 
                Q(user__first_name__icontains=search) | 
                Q(user__last_name__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        tenant = getattr(self.request, "tenant", None)
        
        # Super Admin fallback: check request data or default to first tenant
        if not tenant and getattr(self.request.user, "is_super_admin", False):
            tenant_id = self.request.data.get("tenant_id")
            if tenant_id:
                try:
                    tenant = Tenant.objects.get(pk=tenant_id)
                except Tenant.DoesNotExist:
                    pass
            
            if not tenant:
                # Fallback to the first tenant if only one exists (common for demo)
                first_tenant = Tenant.objects.first()
                if first_tenant:
                    tenant = first_tenant

        # Force tenant context onto request so middleware/logs can use it
        self.request.tenant = tenant
        
        if not tenant:
            raise PermissionDenied("Missing tenant")
            
        # Pass tenant directly to save to ensure it's in validated_data
        instance = serializer.save(tenant=tenant)
        log_action(tenant=tenant, actor=self.request.user, action="create", obj=instance)
        try:
            send_login_link_email(instance.user)
        except Exception:
            pass

    def perform_destroy(self, instance):
        if instance.user.id == self.request.user.id:
            raise PermissionDenied("You cannot delete your own account.")
        tenant = getattr(self.request, "tenant", None)
        log_action(tenant=tenant, actor=self.request.user, action="delete", obj=instance)
        user = instance.user
        user.deleted_at = timezone.now()
        user.is_active = False
        user.save(update_fields=["deleted_at", "is_active"])

    @action(detail=True, methods=["post"], url_path="send-invitation")
    def send_invitation(self, request, pk=None):
        instance = self.get_object()
        send_invitation_email(instance.user, request)
        return Response({"status": "invitation sent"})

    @action(detail=True, methods=["patch"], url_path="toggle-status")
    def toggle_status(self, request, pk=None):
        instance = self.get_object()
        user = instance.user
        user.is_active = not user.is_active
        user.save(update_fields=["is_active"])
        log_action(
            tenant=getattr(request, "tenant", None),
            actor=request.user,
            action="toggle_status",
            obj=instance,
            payload={"is_active": user.is_active}
        )
        return Response({"status": "success", "is_active": user.is_active})


class TimeLogViewSet(TenantScopedViewSet):
    queryset = TimeLog.objects.select_related("employee")
    serializer_class = TimeLogSerializer
    permission_classes = [IsTenantAdmin | IsManager | IsEmployee]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if getattr(user, "is_super_admin", False):
            return qs
        role = getattr(user.employee_profile, "role", None) if hasattr(user, "employee_profile") else None
        if role == "MANAGER":
            qs = qs.filter(employee__manager=user.employee_profile)
        elif role == "EMPLOYEE":
            qs = qs.filter(employee__user=user)
        start = self.request.query_params.get("start")
        end = self.request.query_params.get("end")
        if start:
            qs = qs.filter(clock_in__date__gte=start)
        if end:
            qs = qs.filter(clock_in__date__lte=end)
        return qs

    def destroy(self, request, *args, **kwargs):
        role = getattr(request.user.employee_profile, "role", None) if hasattr(request.user, "employee_profile") else None
        if role == "MANAGER":
            raise PermissionDenied("Managers cannot delete time logs")
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=["post"], permission_classes=[IsEmployee])
    def clock_in(self, request):
        employee = request.user.employee_profile
        tenant = employee.tenant
        today = timezone.localdate()
        existing = TimeLog.objects.filter(
            tenant=tenant,
            employee=employee,
            clock_in__date=today,
            clock_out__isnull=True,
        ).first()
        if existing:
            return Response({"detail": "Active session already exists"}, status=status.HTTP_400_BAD_REQUEST)
        now = timezone.now()
        timelog = TimeLog.objects.create(
            tenant=tenant,
            employee=employee,
            clock_in=now,
        )
        log_action(tenant=tenant, actor=request.user, action="clock_in", obj=timelog)
        try:
            import os, json, redis
            r = redis.Redis(host=os.environ.get("REDIS_HOST", "redis"), port=int(os.environ.get("REDIS_PORT", "6379")), decode_responses=True)
            r.publish(f"events:{tenant.id}", json.dumps({"type": "clock_in", "employeeId": employee.id, "time": now.isoformat()}))
        except Exception:
            pass
        return Response(TimeLogSerializer(timelog).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["post"], permission_classes=[IsEmployee])
    def clock_out(self, request):
        employee = request.user.employee_profile
        tenant = employee.tenant
        today = timezone.localdate()
        timelog = TimeLog.objects.filter(
            tenant=tenant,
            employee=employee,
            clock_in__date=today,
            clock_out__isnull=True,
        ).first()
        if not timelog:
            return Response({"detail": "No active session"}, status=status.HTTP_400_BAD_REQUEST)
        now = timezone.now()
        timelog.clock_out = now
        duration = int((now - timelog.clock_in).total_seconds())
        if timelog.active_seconds == 0 and timelog.idle_seconds == 0:
            timelog.active_seconds = max(duration - 600, 0)
            timelog.idle_seconds = duration - timelog.active_seconds
        timelog.save(update_fields=["clock_out", "active_seconds", "idle_seconds"])
        log_action(tenant=tenant, actor=request.user, action="clock_out", obj=timelog)
        try:
            import os, json, redis
            r = redis.Redis(host=os.environ.get("REDIS_HOST", "redis"), port=int(os.environ.get("REDIS_PORT", "6379")), decode_responses=True)
            r.publish(f"events:{tenant.id}", json.dumps({"type": "clock_out", "employeeId": employee.id, "time": now.isoformat()}))
        except Exception:
            pass
        return Response(TimeLogSerializer(timelog).data)


class ScreenshotViewSet(TenantScopedViewSet):
    queryset = Screenshot.objects.select_related("employee")
    serializer_class = ScreenshotSerializer
    permission_classes = [IsTenantAdmin | IsManager | IsEmployee]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if getattr(user, "is_super_admin", False):
            return qs
        role = getattr(user.employee_profile, "role", None) if hasattr(user, "employee_profile") else None
        if role == "MANAGER":
            qs = qs.filter(employee__manager=user.employee_profile)
        elif role == "EMPLOYEE":
            settings_obj, _ = TenantSettings.objects.get_or_create(tenant=getattr(self.request, "tenant", None))
            if not settings_obj.allow_employee_screenshots:
                return qs.none()
            qs = qs.filter(employee__user=user)
        start = self.request.query_params.get("start")
        end = self.request.query_params.get("end")
        if start:
            qs = qs.filter(captured_at__date__gte=start)
        if end:
            qs = qs.filter(captured_at__date__lte=end)
        return qs

    def destroy(self, request, *args, **kwargs):
        role = getattr(request.user.employee_profile, "role", None) if hasattr(request.user, "employee_profile") else None
        if role == "MANAGER":
            raise PermissionDenied("Managers cannot delete screenshots")
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=["post"], permission_classes=[IsEmployee])
    def presign_upload(self, request):
        employee = request.user.employee_profile
        tenant = employee.tenant
        settings_obj, _ = TenantSettings.objects.get_or_create(tenant=tenant)
        if not settings_obj.allow_employee_screenshots:
            raise PermissionDenied("Screenshots disabled by tenant settings")
        key = build_screenshot_key(tenant.id, employee.id)
        url = generate_presigned_put_url(key)
        is_idle = request.data.get("is_idle", False)
        if isinstance(is_idle, str):
            is_idle = is_idle.lower() == "true"
        
        screenshot = Screenshot.objects.create(
            tenant=tenant,
            employee=employee,
            s3_key=key,
            captured_at=timezone.now(),
            is_idle=is_idle,
            app_name=str(request.data.get("app_name") or ""),
            window_title=str(request.data.get("window_title") or ""),
        )
        try:
            import os, json, redis
            r = redis.Redis(host=os.environ.get("REDIS_HOST", "redis"), port=int(os.environ.get("REDIS_PORT", "6379")), decode_responses=True)
            r.publish(f"events:{tenant.id}", json.dumps({
                "type": "screenshot_created",
                "employeeId": employee.id,
                "screenshotId": screenshot.id,
                "capturedAt": screenshot.captured_at.isoformat()
            }))
        except Exception:
            pass
        if "minio:9000" in url:
            url = url.replace("minio:9000", "localhost:9000")
        return Response({"upload_url": url, "screenshot_id": screenshot.id, "s3_key": key})

    @action(detail=True, methods=["get"])
    def presign_view(self, request, pk=None):
        screenshot = self.get_object()
        role = getattr(request.user.employee_profile, "role", None) if hasattr(request.user, "employee_profile") else None
        settings_obj, _ = TenantSettings.objects.get_or_create(tenant=getattr(self.request, "tenant", None))
        visibility = settings_obj.screenshot_visibility
        if visibility == "metrics_only":
            raise PermissionDenied("Screenshots are disabled in metrics-only mode")
        if visibility == "admin_only" and role == "MANAGER":
            raise PermissionDenied("Managers cannot view raw screenshots in admin-only mode")
        url = generate_presigned_get_url(screenshot.s3_key)
        if "minio:9000" in url:
            url = url.replace("minio:9000", "localhost:9000")
        return Response({"url": url})


class DailyReportViewSet(TenantScopedViewSet):
    queryset = DailyReport.objects.select_related("employee")
    serializer_class = DailyReportSerializer
    permission_classes = [IsTenantAdmin | IsManager | IsEmployee]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if getattr(user, "is_super_admin", False):
            return qs
        role = getattr(user.employee_profile, "role", None) if hasattr(user, "employee_profile") else None
        if role == "MANAGER":
            return qs.filter(employee__manager=user.employee_profile)
        if role == "EMPLOYEE":
            return qs.filter(employee__user=user)
        return qs


class ReportsViewSet(viewsets.ViewSet):
    @action(detail=False, methods=["get"], url_path="user-time")
    def user_time(self, request):
        user = request.user
        if not user.is_authenticated or not hasattr(user, "employee_profile"):
            raise PermissionDenied()
        role = user.employee_profile.role
        report_date = request.query_params.get("date") or str(timezone.localdate())
        try:
            report_day = date.fromisoformat(report_date)
        except ValueError:
            raise PermissionDenied("Invalid date")

        employee_qs = EmployeeProfile.objects.filter(tenant=request.tenant).select_related("user", "department", "manager")
        if role == "MANAGER":
            employee_qs = employee_qs.filter(manager=user.employee_profile)
        elif role not in ("TENANT_ADMIN", "HR"):
            raise PermissionDenied("Not allowed")

        employee_ids = list(employee_qs.values_list("id", flat=True))
        logs = (
            TimeLog.objects.filter(tenant=request.tenant, employee_id__in=employee_ids, clock_in__date=report_day)
            .values("employee_id")
            .annotate(clock_in_min=Min("clock_in"), clock_out_max=Max("clock_out"), idle_sum=Sum("idle_seconds"))
        )
        by_employee = {l["employee_id"]: l for l in logs}

        rows = []
        row_id = 1
        for emp in employee_qs:
            log = by_employee.get(emp.id)
            if not log:
                continue
            total_screens = Screenshot.objects.filter(tenant=request.tenant, employee=emp, captured_at__date=report_day).count()
            similar_screens = ScreenMatch.objects.filter(
                tenant=request.tenant,
                screenshot__employee=emp,
                screenshot__captured_at__date=report_day,
                similarity__gte=90.0,
            ).count()
            screen_match_pct = round((similar_screens / total_screens) * 100, 2) if total_screens else 0.0
            rows.append(
                {
                    "id": row_id,
                    "userName": emp.user.email.split("@")[0].title(),
                    "clockIn": log["clock_in_min"].strftime("%H:%M") if log["clock_in_min"] else "",
                    "clockOut": log["clock_out_max"].strftime("%H:%M") if log["clock_out_max"] else "",
                    "department": emp.department.name if emp.department else "",
                    "totalScreens": total_screens,
                    "similarScreens": similar_screens,
                    "screenMatchPct": screen_match_pct,
                    "idleSeconds": int(log["idle_sum"] or 0),
                }
            )
            row_id += 1

        return Response({"date": str(report_day), "rows": rows})


class DashboardViewSet(viewsets.ViewSet):
    permission_classes = [IsTenantAdmin]

    @action(detail=False, methods=["get"])
    def stats(self, request):
        tenant = request.tenant
        today = timezone.localdate()
        
        # 1. Active Users (Employees with status active)
        active_users_count = EmployeeProfile.objects.filter(tenant=tenant, user__is_active=True).count()
        
        # 2. Screenshots Today
        screenshots_today = Screenshot.objects.filter(tenant=tenant, captured_at__date=today).count()
        
        # 3. Hours Tracked (Total active time today for all employees)
        total_active_seconds = TimeLog.objects.filter(
            tenant=tenant, 
            clock_in__date=today
        ).aggregate(total=Sum("active_seconds"))["total"] or 0
        hours_tracked = round(total_active_seconds / 3600, 2)
        
        # 4. Productivity Score (Active / (Active + Idle))
        total_idle_seconds = TimeLog.objects.filter(
            tenant=tenant, 
            clock_in__date=today
        ).aggregate(total=Sum("idle_seconds"))["total"] or 0
        
        total_time = total_active_seconds + total_idle_seconds
        productivity_score = 0
        if total_time > 0:
            productivity_score = round((total_active_seconds / total_time) * 100)
            
        # 5. Weekly Data (Last 7 days)
        weekly_data = []
        for i in range(6, -1, -1):
            d = today - timedelta(days=i)
            day_logs = TimeLog.objects.filter(tenant=tenant, clock_in__date=d).aggregate(total=Sum("active_seconds"))
            day_hours = round((day_logs["total"] or 0) / 3600, 2)
            weekly_data.append({"name": d.strftime("%a"), "hours": day_hours, "fullDate": str(d)})
            
        # 6. Productivity Distribution (Categorize employees by productivity %)
        employees_worked = TimeLog.objects.filter(tenant=tenant, clock_in__date=today).values("employee_id").annotate(
            active=Sum("active_seconds"),
            idle=Sum("idle_seconds")
        )
        
        productive_count = 0
        neutral_count = 0
        unproductive_count = 0
        
        for e in employees_worked:
            a = e["active"] or 0
            i = e["idle"] or 0
            t = a + i
            if t > 0:
                score = (a / t) * 100
                if score >= 70:
                    productive_count += 1
                elif score >= 40:
                    neutral_count += 1
                else:
                    unproductive_count += 1
                    
        productivity_data = [
            {"name": "Productive", "value": productive_count, "color": "#2e7d32"},
            {"name": "Neutral", "value": neutral_count, "color": "#ed6c02"},
            {"name": "Unproductive", "value": unproductive_count, "color": "#d32f2f"},
        ]

        return Response({
            "stats": [
                {"label": "Active Users", "value": str(active_users_count), "icon": "people"},
                {"label": "Screenshots Today", "value": str(screenshots_today), "icon": "screenshot"},
                {"label": "Hours Tracked", "value": str(hours_tracked), "icon": "timer"},
                {"label": "Productivity Score", "value": f"{productivity_score}%", "icon": "assessment"},
            ],
            "weeklyData": weekly_data,
            "productivityData": productivity_data
        })


class ManagerViewSet(viewsets.ViewSet):
    @action(detail=False, methods=["get"])
    def overview(self, request):
        user = request.user
        if not user.is_authenticated or not hasattr(user, "employee_profile"):
            raise PermissionDenied()
        if user.employee_profile.role != "MANAGER":
            raise PermissionDenied("Only managers")

        start_param = request.query_params.get("start") or str(timezone.localdate())
        end_param = request.query_params.get("end") or start_param
        try:
            start = date.fromisoformat(start_param)
            end = date.fromisoformat(end_param)
        except ValueError:
            raise PermissionDenied("Invalid date")

        cache_key = f"mgr_overview:{request.tenant.id}:{user.employee_profile.id}:{start}:{end}"
        cached = cache.get(cache_key)
        if cached:
            return Response(cached)

        team = EmployeeProfile.objects.filter(tenant=request.tenant, manager=user.employee_profile).select_related("user")
        team_ids = list(team.values_list("id", flat=True))
        logs = (
            TimeLog.objects.filter(tenant=request.tenant, employee_id__in=team_ids, clock_in__date__gte=start, clock_in__date__lte=end)
            .values("employee_id")
            .annotate(active_sum=Sum("active_seconds"), idle_sum=Sum("idle_seconds"))
        )
        by_emp = {l["employee_id"]: l for l in logs}

        screenshots = (
            Screenshot.objects.filter(tenant=request.tenant, employee_id__in=team_ids, captured_at__date__gte=start, captured_at__date__lte=end)
            .values("employee_id")
            .annotate(count=Count("id"))
        )
        shot_by_emp = {s["employee_id"]: s["count"] for s in screenshots}

        employees = []
        for emp in team:
            agg = by_emp.get(emp.id) or {}
            active_seconds = int(agg.get("active_sum") or 0)
            idle_seconds = int(agg.get("idle_sum") or 0)
            employees.append(
                {
                    "employeeId": emp.id,
                    "name": emp.user.email.split("@")[0].title(),
                    "activeHours": round(active_seconds / 3600, 2),
                    "idleHours": round(idle_seconds / 3600, 2),
                    "screenshotCount": int(shot_by_emp.get(emp.id) or 0),
                    "totalHours": round((active_seconds + idle_seconds) / 3600, 2),
                    "idleSeconds": idle_seconds,
                }
            )

        top_idle = sorted(employees, key=lambda x: x["idleSeconds"], reverse=True)[:5]
        payload = {
            "start": str(start),
            "end": str(end),
            "employees": employees,
            "topIdle": [{"name": e["name"], "idleHours": e["idleHours"], "totalHours": e["totalHours"]} for e in top_idle],
        }
        cache.set(cache_key, payload, timeout=60)
        return Response(payload)


class ExportViewSet(viewsets.ViewSet):
    def _parse_dates(self, request):
        start_param = request.query_params.get("start")
        end_param = request.query_params.get("end")
        if not start_param or not end_param:
            raise PermissionDenied("start and end are required")
        try:
            start = date.fromisoformat(start_param)
            end = date.fromisoformat(end_param)
        except ValueError:
            raise PermissionDenied("Invalid date")
        return start, end

    def _build_csv_response(self, rows, filename: str):
        stream = StringIO()
        writer = csv.writer(stream)
        writer.writerow(["ID", "User", "Clock In", "Clock Out", "Dept", "Screens", "Similar", "Match %", "Idle(s)"])
        writer.writerows(rows)
        stream.seek(0)
        response = HttpResponse(stream.read(), content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response

    def _build_xlsx_response(self, rows, filename: str):
        import openpyxl
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["ID", "User", "Clock In", "Clock Out", "Dept", "Screens", "Similar", "Match %", "Idle(s)"])
        for row in rows:
            ws.append(row)
        stream = BytesIO()
        wb.save(stream)
        stream.seek(0)
        response = HttpResponse(stream.read(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response

    def _build_pdf_response(self, rows, filename: str):
        from reportlab.lib.pagesizes import letter
        from reportlab.pdfgen import canvas
        from io import BytesIO

        stream = BytesIO()
        c = canvas.Canvas(stream, pagesize=letter)
        width, height = letter
        y = height - 40
        c.setFont("Helvetica-Bold", 12)
        c.drawString(40, y, "Export")
        y -= 20
        c.setFont("Helvetica", 9)
        headers = ["ID", "User", "Clock In", "Clock Out", "Dept", "Screens", "Similar", "Match %", "Idle(s)"]
        c.drawString(40, y, " | ".join(headers))
        y -= 14
        for row in rows[:60]:
            c.drawString(40, y, " | ".join([str(x) for x in row]))
            y -= 12
            if y < 50:
                c.showPage()
                y = height - 40
        c.save()
        stream.seek(0)
        response = HttpResponse(stream.read(), content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response

    def _format_response(self, fmt: str, rows, filename_base: str):
        fmt = (fmt or "csv").lower()
        if fmt == "xlsx" or fmt == "excel":
            return self._build_xlsx_response(rows, f"{filename_base}.xlsx")
        if fmt == "pdf":
            return self._build_pdf_response(rows, f"{filename_base}.pdf")
        return self._build_csv_response(rows, f"{filename_base}.csv")

    @action(detail=False, methods=["get"])
    def team(self, request):
        user = request.user
        if not user.is_authenticated:
            raise PermissionDenied()
        if not hasattr(user, "employee_profile") or user.employee_profile.role != "MANAGER":
            raise PermissionDenied("Only managers can export team data")
        start, end = self._parse_dates(request)
        export_format = request.query_params.get("format", "csv")
        manager_profile = user.employee_profile
        timelogs = TimeLog.objects.filter(
            employee__manager=manager_profile,
            clock_in__date__gte=start,
            clock_in__date__lte=end,
            tenant=request.tenant,
        ).select_related("employee__user", "employee__department")
        rows = []
        for t in timelogs:
            total_screens = Screenshot.objects.filter(employee=t.employee, tenant=t.tenant, captured_at__date=t.clock_in.date()).count()
            similar = 0
            match_pct = 0
            rows.append(
                [
                    t.id,
                    t.employee.user.email,
                    t.clock_in.isoformat(),
                    t.clock_out.isoformat() if t.clock_out else "",
                    t.employee.department.name if t.employee.department else "",
                    total_screens,
                    similar,
                    match_pct,
                    t.idle_seconds,
                ]
            )
        ExportJob.objects.create(
            tenant=request.tenant,
            actor=request.user,
            scope="team",
            export_format=str(export_format),
            params={"start": str(start), "end": str(end)},
        )
        log_action(
            tenant=request.tenant,
            actor=request.user,
            action="export_team",
            payload={"start": str(start), "end": str(end), "format": str(export_format)},
        )
        return self._format_response(str(export_format), rows, "team_export")

    @action(detail=False, methods=["get"])
    def my(self, request):
        user = request.user
        if not user.is_authenticated or not hasattr(user, "employee_profile"):
            raise PermissionDenied()
        start, end = self._parse_dates(request)
        export_format = request.query_params.get("format", "csv")
        employee = user.employee_profile
        timelogs = TimeLog.objects.filter(
            employee=employee,
            clock_in__date__gte=start,
            clock_in__date__lte=end,
            tenant=request.tenant,
        ).select_related("employee__user", "employee__department")
        rows = []
        for t in timelogs:
            total_screens = Screenshot.objects.filter(employee=t.employee, tenant=t.tenant, captured_at__date=t.clock_in.date()).count()
            similar = 0
            match_pct = 0
            rows.append(
                [
                    t.id,
                    t.employee.user.email,
                    t.clock_in.isoformat(),
                    t.clock_out.isoformat() if t.clock_out else "",
                    t.employee.department.name if t.employee.department else "",
                    total_screens,
                    similar,
                    match_pct,
                    t.idle_seconds,
                ]
            )
        ExportJob.objects.create(
            tenant=request.tenant,
            actor=request.user,
            scope="self",
            export_format=str(export_format),
            params={"start": str(start), "end": str(end)},
        )
        log_action(
            tenant=request.tenant,
            actor=request.user,
            action="export_self",
            payload={"start": str(start), "end": str(end), "format": str(export_format)},
        )
        return self._format_response(str(export_format), rows, "my_export")

    @action(detail=False, methods=["get"])
    def history(self, request):
        user = request.user
        if not user.is_authenticated or not hasattr(user, "employee_profile"):
            raise PermissionDenied()
        if user.employee_profile.role not in ("TENANT_ADMIN", "HR"):
            raise PermissionDenied("Only tenant admins")
        items = ExportJob.objects.filter(tenant=request.tenant).order_by("-created_at")[:200]
        return Response(
            {
                "items": [
                    {
                        "id": e.id,
                        "scope": e.scope,
                        "format": e.export_format,
                        "params": e.params,
                        "createdAt": e.created_at.isoformat(),
                        "actorEmail": e.actor.email if e.actor else None,
                    }
                    for e in items
                ]
            }
        )


class AppViewSet(viewsets.ViewSet):
    @action(detail=False, methods=["get"], url_path="active-session")
    def active_session(self, request):
        user = request.user
        if not user.is_authenticated or not hasattr(user, "employee_profile"):
            raise PermissionDenied()
        if user.employee_profile.role != "EMPLOYEE":
            raise PermissionDenied()
        employee = user.employee_profile
        today = timezone.localdate()
        log = TimeLog.objects.filter(tenant=request.tenant, employee=employee, clock_in__date=today, clock_out__isnull=True).first()
        if not log:
            return Response({"active": False, "session": None})
        return Response({"active": True, "session": TimeLogSerializer(log).data})

    @action(detail=False, methods=["get"], url_path="status")
    def status(self, request):
        user = request.user
        if not user.is_authenticated or not hasattr(user, "employee_profile"):
            raise PermissionDenied()
        employee = user.employee_profile
        today = timezone.localdate()
        active = TimeLog.objects.filter(tenant=request.tenant, employee=employee, clock_in__date=today, clock_out__isnull=True).exists()
        idle_seconds = 0
        try:
            from .models import AgentHeartbeat
            hb = AgentHeartbeat.objects.filter(tenant=request.tenant, employee=employee).first()
            idle_seconds = int(getattr(hb, "idle_seconds", 0) or 0)
        except Exception:
            idle_seconds = 0
        return Response({"status": "ACTIVE" if active else "IDLE", "idleSeconds": idle_seconds})

    @action(detail=False, methods=["get"], url_path="users-active")
    def users_active(self, request):
        user = request.user
        if not user.is_authenticated or not hasattr(user, "employee_profile"):
            raise PermissionDenied()
        today = timezone.localdate()
        qs = TimeLog.objects.filter(tenant=request.tenant, clock_in__date=today, clock_out__isnull=True).values("employee_id").distinct()
        count = qs.count()
        employee_ids = [row["employee_id"] for row in qs]
        emps = EmployeeProfile.objects.filter(id__in=employee_ids).select_related("user")
        active_users = [{"id": e.id, "email": e.user.email} for e in emps]
        return Response({"count": count, "activeUsers": active_users})
 
    @action(detail=False, methods=["get"], url_path="events")
    def events(self, request):
        user = request.user
        if not user.is_authenticated:
            raise PermissionDenied()
        tenant = getattr(request, "tenant", None)
        if not tenant and hasattr(user, "employee_profile"):
            tenant = user.employee_profile.tenant
        if not tenant:
            raise PermissionDenied()
        try:
            import os, redis, time
            r = redis.Redis(host=os.environ.get("REDIS_HOST", "redis"), port=int(os.environ.get("REDIS_PORT", "6379")), decode_responses=True)
            pubsub = r.pubsub()
            pubsub.subscribe(f"events:{tenant.id}")
            def generate():
                yield "retry: 5000\n\n"
                while True:
                    msg = pubsub.get_message(ignore_subscribe_messages=True, timeout=5)
                    if msg and msg.get("type") == "message":
                        data = msg.get("data")
                        yield f"data: {data}\n\n"
                    time.sleep(0.5)
            return StreamingHttpResponse(generate(), content_type="text/event-stream")
        except Exception:
            return HttpResponse(status=500)
    @action(detail=False, methods=["get"])
    def status(self, request):
        user = request.user
        if not user.is_authenticated or not hasattr(user, "employee_profile"):
            raise PermissionDenied()
        if user.employee_profile.role != "EMPLOYEE":
            raise PermissionDenied()
        employee = user.employee_profile
        hb = AgentHeartbeat.objects.filter(tenant=request.tenant, employee=employee).first()
        if hb:
            return Response({"status": "Idle" if hb.idle_seconds >= 300 else "Working", "idleSeconds": hb.idle_seconds})
        last_shot = Screenshot.objects.filter(tenant=request.tenant, employee=employee).order_by("-captured_at").first()
        is_idle = bool(last_shot.is_idle) if last_shot else False
        return Response({"status": "Idle" if is_idle else "Working", "idleSeconds": 0})

    @action(detail=False, methods=["get", "post"], url_path="settings")
    def app_settings(self, request):
        user = request.user
        if not user.is_authenticated or not hasattr(user, "employee_profile"):
            raise PermissionDenied()
        
        # Only Tenant Admin can update settings
        if request.method == "POST":
            if user.employee_profile.role != "TENANT_ADMIN":
                raise PermissionDenied("Only tenant admins can update settings")
            
            settings_obj, _ = TenantSettings.objects.get_or_create(tenant=request.tenant)
            data = request.data
            
            if "allowEmployeeScreenshots" in data:
                settings_obj.allow_employee_screenshots = data["allowEmployeeScreenshots"]
            if "screenshotIntervalSeconds" in data:
                settings_obj.screenshot_interval_seconds = int(data["screenshotIntervalSeconds"])
            if "idleTimeoutSeconds" in data:
                settings_obj.idle_timeout_seconds = int(data["idleTimeoutSeconds"])
            if "screenshotVisibility" in data:
                settings_obj.screenshot_visibility = data["screenshotVisibility"]
            if "dataRetentionDays" in data:
                settings_obj.data_retention_days = int(data["dataRetentionDays"])
                
            settings_obj.save()
            
            log_action(
                tenant=request.tenant,
                actor=request.user,
                action="update_settings",
                payload=data
            )

        settings_obj, _ = TenantSettings.objects.get_or_create(tenant=request.tenant)
        return Response(
            {
                "allowEmployeeScreenshots": settings_obj.allow_employee_screenshots,
                "screenshotIntervalSeconds": int(settings_obj.screenshot_interval_seconds or 300),
                "idleTimeoutSeconds": int(settings_obj.idle_timeout_seconds or 300),
                "screenshotVisibility": settings_obj.screenshot_visibility,
                "dataRetentionDays": int(settings_obj.data_retention_days or 30),
            }
        )


class AgentViewSet(viewsets.ViewSet):
    @action(detail=False, methods=["post"])
    def heartbeat(self, request):
        user = request.user
        if not user.is_authenticated or not hasattr(user, "employee_profile"):
            raise PermissionDenied()
        employee = user.employee_profile
        if employee.role != "EMPLOYEE":
            raise PermissionDenied()
        now = timezone.now()
        idle_seconds = int(request.data.get("idle_seconds") or 0)
        hb, _ = AgentHeartbeat.objects.update_or_create(
            tenant=request.tenant,
            employee=employee,
            defaults={"last_seen_at": now, "idle_seconds": max(idle_seconds, 0)},
        )
        return Response({"ok": True, "lastSeenAt": hb.last_seen_at.isoformat()})


class AuditLogViewSet(TenantScopedViewSet):
    queryset = AuditLog.objects.all().order_by("-created_at")
    serializer_class = AuditLogSerializer
    permission_classes = [IsTenantAdmin]
    pagination_class = None


class WebVisitViewSet(TenantScopedViewSet):
    queryset = WebVisit.objects.all().order_by("-visit_time")
    serializer_class = WebVisitSerializer
    permission_classes = [IsTenantAdmin | IsManager | IsEmployee]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if getattr(user, "is_super_admin", False):
            return qs
        role = getattr(user.employee_profile, "role", None) if hasattr(user, "employee_profile") else None
        if role == "MANAGER":
            qs = qs.filter(employee__manager=user.employee_profile)
        elif role == "EMPLOYEE":
            qs = qs.filter(employee__user=user)
        return qs

    def perform_create(self, serializer):
        tenant = getattr(self.request, "tenant", None)
        if not tenant:
            raise PermissionDenied("Missing tenant")
        employee = self.request.user.employee_profile
        serializer.save(tenant=tenant, employee=employee)


class KeystrokeLogViewSet(TenantScopedViewSet):
    queryset = KeystrokeLog.objects.all().order_by("-captured_at")
    serializer_class = KeystrokeLogSerializer
    permission_classes = [IsTenantAdmin | IsManager | IsEmployee]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if getattr(user, "is_super_admin", False):
            return qs
        role = getattr(user.employee_profile, "role", None) if hasattr(user, "employee_profile") else None
        if role == "MANAGER":
            qs = qs.filter(employee__manager=user.employee_profile)
        elif role == "EMPLOYEE":
            qs = qs.filter(employee__user=user)
        return qs

    def perform_create(self, serializer):
        tenant = getattr(self.request, "tenant", None)
        if not tenant:
            raise PermissionDenied("Missing tenant")
        employee = self.request.user.employee_profile
        serializer.save(tenant=tenant, employee=employee)
