from typing import Optional

from django.conf import settings
from rest_framework.request import Request
from rest_framework_simplejwt.authentication import JWTAuthentication


class CookieJWTAuthentication(JWTAuthentication):
    def get_raw_token(self, header: Optional[str]) -> Optional[str]:
        return None

    def authenticate(self, request: Request):
        raw_token = request.COOKIES.get(settings.JWT_ACCESS_COOKIE_NAME)
        if not raw_token:
            return None
        try:
            validated_token = self.get_validated_token(raw_token)
        except Exception:
            # If token is invalid/expired, return None to allow anonymous access
            # This is crucial for endpoints like 'refresh' that need to work even if access token is expired
            return None
        return self.get_user(validated_token), validated_token

