import logging

import django_filters as df
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.crm.models import Lead

from . import services
from .models import Call, CallDirection, CallStatus
from .serializers import (CallSerializer, LiveCallSerializer, OriginateResultSerializer, OriginateSerializer,
                          RecordingSerializer)

log = logging.getLogger(__name__)


class CallFilter(df.FilterSet):
    lead = df.NumberFilter()
    user = df.NumberFilter()
    direction = df.ChoiceFilter(choices=CallDirection.choices)
    status = df.MultipleChoiceFilter(choices=CallStatus.choices)
    date_from = df.DateFilter(field_name="started_at", lookup_expr="date__gte")
    date_to = df.DateFilter(field_name="started_at", lookup_expr="date__lte")
    phone = df.CharFilter(field_name="phone", lookup_expr="contains")

    class Meta:
        model = Call
        fields = []


class CallViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Qo'ng'iroqlar tarixi. Lid kartasi uchun: ?lead=<id>. Operator o'z lidlari va o'z qo'ng'iroqlarini ko'radi."""

    serializer_class = CallSerializer
    filterset_class = CallFilter
    ordering_fields = ["started_at", "duration", "talk_seconds"]

    queryset = Call.objects.none()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Call.objects.none()
        return services.visible_calls(self.request.user)

    @extend_schema(responses=LiveCallSerializer(many=True), filters=False)
    @action(detail=False, methods=["get"], pagination_class=None, filter_backends=[])
    def live(self, request):
        """Menga hozir kelayotgan kiruvchi qo'ng'iroqlar (frontend har 5 soniyada so'raydi)."""
        return Response(LiveCallSerializer(services.live_calls(request.user), many=True).data)

    @extend_schema(request=OriginateSerializer, responses=OriginateResultSerializer)
    @action(detail=False, methods=["post"])
    def originate(self, request):
        """Kartadan qo'ng'iroq: avval xodimning telefoni jiringlaydi, keyin mijozga ulanadi."""
        s = OriginateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        lead = get_object_or_404(Lead.objects.select_related("contact"), pk=s.validated_data["lead"])
        phone = services.originate(request.user, lead, s.validated_data.get("phone", ""))
        return Response({"phone": phone, "extension": request.user.pbx_extension})

    @extend_schema(responses=RecordingSerializer)
    @action(detail=True, methods=["get"])
    def recording(self, request, pk=None):
        """Yozuvni tinglash: PBX'dagi fayl havolasi faqat ruxsati bor xodimga beriladi
        (ro'yxatda havola ko'rinmaydi)."""
        call = self.get_object()
        if not call.recording_url:
            raise NotFound("Bu qo'ng'iroqning yozuvi yo'q.")
        return Response({"url": call.recording_url})


class PbxWebhookView(APIView):
    """onlinePBX HTTP-bildirishnomalari. Manzil: /api/telephony/onlinepbx/<ONLINEPBX_WEBHOOK_TOKEN>/"""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=None, responses={200: None})
    def post(self, request, token: str):
        if not services.check_webhook_token(token):
            return Response(status=403)
        try:
            services.handle_pbx_event(request.data)
        except Exception:  # noqa: BLE001 — PBX'ga xato qaytarsak qayta-qayta yuboradi; logga yozamiz
            log.exception("onlinePBX webhookni qayta ishlab bo'lmadi")
        return Response({"ok": True})
