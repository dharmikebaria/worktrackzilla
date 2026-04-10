from __future__ import annotations

import io
from datetime import timedelta

import numpy as np
from PIL import Image
from celery import shared_task
from django.conf import settings
from django.db.models import Sum
from django.utils import timezone

from .audit import log_action
from .models import AgentHeartbeat, DailyReport, EmployeeProfile, ScreenMatch, Screenshot, Tenant, TenantSettings, TimeLog
from .storage import s3_client


def _dct_1d(x: np.ndarray) -> np.ndarray:
    n = x.shape[0]
    x2 = np.concatenate([x, x[::-1]])
    y = np.fft.fft(x2)
    k = np.arange(n)
    factor = np.exp((-1j * np.pi * k) / (2 * n))
    return np.real(y[:n] * factor)


def _dct_2d(a: np.ndarray) -> np.ndarray:
    tmp = np.apply_along_axis(_dct_1d, 1, a)
    return np.apply_along_axis(_dct_1d, 0, tmp)


def _phash_int_from_png_bytes(png_bytes: bytes) -> int:
    img = Image.open(io.BytesIO(png_bytes)).convert("L").resize((32, 32), Image.Resampling.LANCZOS)
    pixels = np.asarray(img, dtype=np.float32)
    dct = _dct_2d(pixels)
    low = dct[:8, :8].flatten()
    median = float(np.median(low[1:]))
    bits = (low > median).astype(np.uint8)
    bits[0] = 0
    out = 0
    for b in bits.tolist():
        out = (out << 1) | int(b)
    return int(out)


def _hamming_distance_64(a: int, b: int) -> int:
    return int((a ^ b).bit_count())


@shared_task
def auto_punch_out_stale_sessions():
    now = timezone.now()
    cutoff_minutes = 30
    open_logs = TimeLog.objects.filter(clock_out__isnull=True)
    for log in open_logs:
        hb = AgentHeartbeat.objects.filter(tenant=log.tenant, employee=log.employee).first()
        if not hb:
            if (now - log.clock_in).total_seconds() > cutoff_minutes * 60:
                log.clock_out = log.clock_in + timedelta(minutes=cutoff_minutes)
                log.save(update_fields=["clock_out"])
                log_action(tenant=log.tenant, actor=log.employee.user, action="auto_punch_out", obj=log)
            continue
        if (now - hb.last_seen_at).total_seconds() > cutoff_minutes * 60:
            log.clock_out = hb.last_seen_at
            log.save(update_fields=["clock_out"])
            log_action(tenant=log.tenant, actor=log.employee.user, action="auto_punch_out", obj=log)


@shared_task
def compute_screen_matching_for_day(date_iso: str | None = None, similar_pct_threshold: float = 90.0):
    day = timezone.localdate() if not date_iso else timezone.datetime.fromisoformat(date_iso).date()
    client = s3_client()
    bucket = settings.AWS_STORAGE_BUCKET_NAME

    for tenant in Tenant.objects.all():
        employees = EmployeeProfile.objects.filter(tenant=tenant)
        for emp in employees:
            ScreenMatch.objects.filter(tenant=tenant, screenshot__employee=emp, screenshot__captured_at__date=day).delete()
            shots = list(
                Screenshot.objects.filter(tenant=tenant, employee=emp, captured_at__date=day).order_by("captured_at")
            )
            prev_hash = None
            prev_shot = None
            for shot in shots:
                try:
                    obj = client.get_object(Bucket=bucket, Key=shot.s3_key)
                    data = obj["Body"].read()
                    current_hash = _phash_int_from_png_bytes(data)
                except Exception:
                    continue
                if prev_hash is not None and prev_shot is not None:
                    dist = _hamming_distance_64(prev_hash, current_hash)
                    similarity = round(((64 - dist) / 64) * 100, 2)
                    ScreenMatch.objects.create(
                        tenant=tenant,
                        screenshot=shot,
                        matched_screenshot=prev_shot,
                        similarity=similarity,
                    )
                prev_hash = current_hash
                prev_shot = shot


@shared_task
def generate_daily_reports_for_day(date_iso: str | None = None, similar_pct_threshold: float = 90.0):
    day = timezone.localdate() if not date_iso else timezone.datetime.fromisoformat(date_iso).date()
    for tenant in Tenant.objects.all():
        employees = EmployeeProfile.objects.filter(tenant=tenant)
        for emp in employees:
            logs = TimeLog.objects.filter(tenant=tenant, employee=emp, clock_in__date=day)
            agg = logs.aggregate(active_sum=Sum("active_seconds"), idle_sum=Sum("idle_seconds"))
            total_active = int(agg.get("active_sum") or 0)
            total_idle = int(agg.get("idle_sum") or 0)
            total_screens = Screenshot.objects.filter(tenant=tenant, employee=emp, captured_at__date=day).count()
            similar_screens = ScreenMatch.objects.filter(
                tenant=tenant,
                screenshot__employee=emp,
                screenshot__captured_at__date=day,
                similarity__gte=similar_pct_threshold,
            ).count()
            screen_match_pct = round((similar_screens / total_screens) * 100, 2) if total_screens else 0.0
            DailyReport.objects.update_or_create(
                tenant=tenant,
                employee=emp,
                date=day,
                defaults={
                    "total_active_seconds": total_active,
                    "total_idle_seconds": total_idle,
                    "summary": "",
                },
            )


@shared_task
def apply_data_retention():
    client = s3_client()
    bucket = settings.AWS_STORAGE_BUCKET_NAME
    today = timezone.localdate()
    for tenant in Tenant.objects.all():
        ts, _ = TenantSettings.objects.get_or_create(tenant=tenant)
        cutoff = today - timedelta(days=int(ts.data_retention_days or 0))
        if ts.data_retention_days <= 0:
            continue
        old_shots = list(Screenshot.objects.filter(tenant=tenant, captured_at__date__lt=cutoff).only("id", "s3_key"))
        if old_shots:
            keys = [{"Key": s.s3_key} for s in old_shots if s.s3_key]
            if keys:
                try:
                    client.delete_objects(Bucket=bucket, Delete={"Objects": keys, "Quiet": True})
                except Exception:
                    pass
            Screenshot.objects.filter(id__in=[s.id for s in old_shots]).delete()
