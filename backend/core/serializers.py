from django.contrib.auth import authenticate
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import (
    Tenant,
    Department,
    User,
    EmployeeProfile,
    TimeLog,
    Screenshot,
    DailyReport,
    AuditLog,
    WebVisit,
    KeystrokeLog,
)
from .permissions import get_user_role


class TenantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tenant
        fields = ["id", "name", "domain", "created_at"]


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ["id", "name", "tenant_id", "created_at"]
        read_only_fields = ["tenant_id", "created_at"]


class UserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False)

    class Meta:
        model = User
        fields = ["id", "email", "first_name", "last_name", "password", "tenant_id", "is_super_admin", "is_active"]
        read_only_fields = ["tenant_id", "is_super_admin"]

    def validate_password(self, value):
        import re
        if len(value) < 8:
            raise serializers.ValidationError("Password must be at least 8 characters long.")
        if not re.search(r'[A-Z]', value):
            raise serializers.ValidationError("Password must contain at least one uppercase letter.")
        if not re.search(r'\d', value):
            raise serializers.ValidationError("Password must contain at least one number.")
        if not re.search(r'[!@#$%^&*(),.?":{}|<>]', value):
            raise serializers.ValidationError("Password must contain at least one special character.")
        return value


class EmployeeProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer()

    class Meta:
        model = EmployeeProfile
        fields = ["id", "user", "tenant_id", "department", "manager", "role"]
        read_only_fields = ["tenant_id"]

    def create(self, validated_data):
        user_data = validated_data.pop("user")
        tenant = validated_data.get("tenant")
        
        # Ensure tenant is present in user creation
        if not tenant:
            # Try to get from context if not in validated_data
            request = self.context.get("request")
            if request and hasattr(request, "tenant"):
                tenant = request.tenant
                
        password = user_data.pop("password", None)
        
        user = User.objects.create(**user_data, tenant=tenant)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save()
        
        # Ensure tenant is set for profile
        validated_data["tenant"] = tenant
        profile = EmployeeProfile.objects.create(user=user, **validated_data)
        return profile

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", None)
        if user_data:
            user = instance.user
            for attr, value in user_data.items():
                if attr == 'password':
                    user.set_password(value)
                else:
                    setattr(user, attr, value)
            user.save()

        return super().update(instance, validated_data)


class TimeLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimeLog
        fields = ["id", "tenant_id", "employee_id", "clock_in", "clock_out", "active_seconds", "idle_seconds", "created_at"]
        read_only_fields = ["tenant_id", "created_at"]


class ScreenshotSerializer(serializers.ModelSerializer):
    class Meta:
        model = Screenshot
        fields = ["id", "tenant_id", "employee_id", "s3_key", "captured_at", "is_idle", "app_name", "window_title", "created_at"]
        read_only_fields = ["tenant_id", "created_at"]


class DailyReportSerializer(serializers.ModelSerializer):
    total_seconds = serializers.SerializerMethodField()
    active_hours = serializers.SerializerMethodField()
    idle_hours = serializers.SerializerMethodField()
    idle_pct = serializers.SerializerMethodField()

    class Meta:
        model = DailyReport
        fields = [
            "id",
            "tenant_id",
            "employee_id",
            "date",
            "total_active_seconds",
            "total_idle_seconds",
            "summary",
            "total_seconds",
            "active_hours",
            "idle_hours",
            "idle_pct",
            "created_at",
        ]
        read_only_fields = ["tenant_id", "created_at"]

    def get_total_seconds(self, obj):
        return int((obj.total_active_seconds or 0) + (obj.total_idle_seconds or 0))

    def get_active_hours(self, obj):
        return round((obj.total_active_seconds or 0) / 3600, 2)

    def get_idle_hours(self, obj):
        return round((obj.total_idle_seconds or 0) / 3600, 2)

    def get_idle_pct(self, obj):
        total = (obj.total_active_seconds or 0) + (obj.total_idle_seconds or 0)
        if total <= 0:
            return 0.0
        return round(((obj.total_idle_seconds or 0) / total) * 100, 2)


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        email = attrs.get("email")
        password = attrs.get("password")
        user = authenticate(request=self.context.get("request"), email=email, password=password)
        if not user:
            raise serializers.ValidationError("Invalid credentials")
        if not user.is_active:
            raise serializers.ValidationError("User inactive")
        if not getattr(user, "is_super_admin", False) and not hasattr(user, "employee_profile"):
            raise serializers.ValidationError("User has no employee profile")
        attrs["user"] = user
        return attrs


class MeSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    tenant = TenantSerializer(read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "is_super_admin", "tenant", "role"]

    def get_role(self, obj):
        return get_user_role(obj)


class CookieTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["is_super_admin"] = getattr(user, "is_super_admin", False)
        token["tenant_id"] = getattr(user, "tenant_id", None)
        token["role"] = get_user_role(user)
        return token


class AuditLogSerializer(serializers.ModelSerializer):
    actor_email = serializers.ReadOnlyField(source="actor.email")

    class Meta:
        model = AuditLog
        fields = ["id", "actor", "actor_email", "action", "object_type", "object_id", "payload", "created_at"]
        read_only_fields = ["id", "actor", "actor_email", "action", "object_type", "object_id", "payload", "created_at"]


class WebVisitSerializer(serializers.ModelSerializer):
    class Meta:
        model = WebVisit
        fields = ["id", "tenant_id", "employee_id", "url", "title", "visit_time", "created_at"]
        read_only_fields = ["tenant_id", "employee_id", "created_at"]


class KeystrokeLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = KeystrokeLog
        fields = ["id", "tenant_id", "employee_id", "window_title", "key_count", "content", "captured_at", "created_at"]
        read_only_fields = ["tenant_id", "employee_id", "created_at"]
