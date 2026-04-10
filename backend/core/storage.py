import uuid
from datetime import datetime

import boto3
from django.conf import settings


def s3_client():
    return boto3.client(
        "s3",
        endpoint_url=settings.AWS_S3_ENDPOINT_URL,
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
        region_name=settings.AWS_S3_REGION_NAME,
    )


def build_screenshot_key(tenant_id: int, employee_id: int) -> str:
    now = datetime.utcnow()
    unique = uuid.uuid4().hex
    return f"tenant_{tenant_id}/employees/{employee_id}/{now.date().isoformat()}/{unique}.png"


def generate_presigned_put_url(key: str, expires_in: int = 3600) -> str:
    client = s3_client()
    return client.generate_presigned_url(
        ClientMethod="put_object",
        Params={
            "Bucket": settings.AWS_STORAGE_BUCKET_NAME,
            "Key": key,
        },
        ExpiresIn=expires_in,
    )


def generate_presigned_get_url(key: str, expires_in: int = 3600) -> str:
    client = s3_client()
    return client.generate_presigned_url(
        ClientMethod="get_object",
        Params={
            "Bucket": settings.AWS_STORAGE_BUCKET_NAME,
            "Key": key,
        },
        ExpiresIn=expires_in,
    )

