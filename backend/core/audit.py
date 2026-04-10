from typing import Any

from .models import AuditLog, Tenant


def log_action(*, tenant: Tenant | None, actor, action: str, obj=None, payload: dict[str, Any] | None = None) -> None:
    AuditLog.objects.create(
        tenant=tenant,
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        action=action,
        object_type=obj.__class__.__name__ if obj is not None else "",
        object_id=str(getattr(obj, "pk", "")) if obj is not None else "",
        payload=payload or None,
    )

