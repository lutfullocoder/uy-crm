import logging

from django.conf import settings
from django.core.cache import cache
from django.db import connection
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

log = logging.getLogger(__name__)


class HealthView(APIView):
    """Monitoring va docker healthcheck uchun: baza va (bo'lsa) Redis ishlayaptimi. Maxfiy ma'lumot bermaydi."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = []

    @extend_schema(responses={200: inline_serializer("Health", {"ok": serializers.BooleanField(),
                                                                "db": serializers.BooleanField(),
                                                                "cache": serializers.BooleanField()})})
    def get(self, request):
        checks = {"db": False, "cache": not settings.REDIS_URL}
        try:
            with connection.cursor() as cur:
                cur.execute("SELECT 1")
            checks["db"] = True
        except Exception:  # noqa: BLE001 — holat tekshiruvi hech qachon 500 bermasin
            log.exception("health: baza javob bermadi")
        if settings.REDIS_URL:
            try:
                cache.set("health", "1", 5)
                checks["cache"] = cache.get("health") == "1"
            except Exception:  # noqa: BLE001
                log.exception("health: Redis javob bermadi")
        ok = all(checks.values())
        return Response({"ok": ok, **checks}, status=200 if ok else 503)
