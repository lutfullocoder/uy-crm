import json
import logging

from django.conf import settings
from django.db import transaction
from django.http import Http404, HttpResponse
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.common.permissions import IsRop

from . import services
from .models import FormChannel, LeadForm, MetaLead, MetaLeadStatus, MetaPage, new_token
from .serializers import (
    FormSubmitResultSerializer, FormSubmitSerializer, LeadFormSerializer, MetaLeadSerializer, MetaPageSerializer,
    SheetRowsResultSerializer, SheetRowsSerializer,
)

log = logging.getLogger(__name__)


class LeadFormViewSet(viewsets.ModelViewSet):
    """Sayt formalari (ROP). Lid kelmagan forma butunlay o'chiriladi, lid kelgani — faqat faolsizlantiriladi."""

    serializer_class = LeadFormSerializer
    permission_classes = [IsRop]
    pagination_class = None
    queryset = LeadForm.objects.all()

    def perform_destroy(self, instance):
        if instance.submissions == 0:
            instance.delete()
            return
        instance.is_active = False
        instance.save(update_fields=["is_active"])

    @extend_schema(request=None, responses=LeadFormSerializer)
    @action(detail=True, methods=["post"], url_path="regenerate-token")
    def regenerate_token(self, request, pk=None):
        form = self.get_object()
        form.token = new_token()
        form.save(update_fields=["token"])
        return Response(LeadFormSerializer(form).data)


class FormSubmitView(APIView):
    """Saytdan lid qabul qilish (ochiq, token URL'da). Boshqa domendan chaqirish mumkin (CORS)."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "lead_form"

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Access-Control-Allow-Origin"] = "*"
        response["Access-Control-Allow-Methods"] = "POST, OPTIONS"
        response["Access-Control-Allow-Headers"] = "Content-Type"
        return response

    @extend_schema(request=FormSubmitSerializer, responses={201: FormSubmitResultSerializer})
    def post(self, request, token):
        form = LeadForm.objects.filter(token=token, is_active=True).select_related("source", "pipeline").first()
        if form is None:
            raise Http404
        ser = FormSubmitSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        if ser.validated_data.get("website"):  # bot — jim qabul qilgandek javob
            return Response({"ok": True}, status=status.HTTP_201_CREATED)
        services.submit_form(form, ser.validated_data)
        # lid ma'lumoti (id, mas'ul) tashqariga qaytarilmaydi
        return Response({"ok": True}, status=status.HTTP_201_CREATED)


class SheetRowsView(FormSubmitView):
    """Google Sheets (Apps Script): bir so'rovda 100 tagacha qator. Ustunlar formadagi moslash bo'yicha."""

    throttle_scope = "lead_form_rows"

    @extend_schema(request=SheetRowsSerializer, responses={200: SheetRowsResultSerializer})
    def post(self, request, token):
        form = (LeadForm.objects.filter(token=token, is_active=True, channel=FormChannel.SHEETS)
                .select_related("source", "pipeline", "stage", "responsible").first())
        if form is None:
            raise Http404
        ser = SheetRowsSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response({"results": services.submit_sheet_rows(form, ser.validated_data["rows"])})


class MetaPageViewSet(viewsets.ModelViewSet):
    serializer_class = MetaPageSerializer
    permission_classes = [IsRop]
    pagination_class = None
    queryset = MetaPage.objects.all()


class MetaLeadViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Meta'dan kelgan lidlar jurnali (ROP): xatolarni ko'rish va qayta urinish. ?status=failed"""

    serializer_class = MetaLeadSerializer
    permission_classes = [IsRop]
    filterset_fields = ["status", "page_id"]
    queryset = MetaLead.objects.all()

    @extend_schema(request=None, responses=MetaLeadSerializer)
    @action(detail=True, methods=["post"])
    def retry(self, request, pk=None):
        ml = self.get_object()
        if ml.status == MetaLeadStatus.DONE:
            return Response({"detail": "Allaqachon qabul qilingan."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            ml = services.process_meta_lead(ml.id)
        except services.MetaError:
            ml.refresh_from_db()
        return Response(MetaLeadSerializer(ml).data)


class MetaWebhookView(APIView):
    """Meta webhook: GET — obunani tasdiqlash, POST — yangi leadgen (imzo X-Hub-Signature-256 tekshiriladi)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(parameters=[OpenApiParameter("hub.mode", str), OpenApiParameter("hub.verify_token", str),
                               OpenApiParameter("hub.challenge", str)], responses={(200, "text/plain"): str})
    def get(self, request):
        p = request.query_params
        token = settings.META_VERIFY_TOKEN
        if token and p.get("hub.mode") == "subscribe" and p.get("hub.verify_token") == token:
            return HttpResponse(p.get("hub.challenge", ""), content_type="text/plain")
        return HttpResponse(status=403)

    @extend_schema(request=None, responses={200: None})
    def post(self, request):
        body = request.body
        if not services.verify_meta_signature(body, request.headers.get("X-Hub-Signature-256", "")):
            return HttpResponse(status=403)
        try:
            payload = json.loads(body)
        except ValueError:
            return HttpResponse(status=400)
        from .tasks import process_meta_lead

        with transaction.atomic():
            ids = services.register_meta_webhook(payload)
        for ml_id in ids:
            try:
                process_meta_lead.delay(ml_id)
            except services.MetaError:
                log.warning("Meta lid %s hozircha o'qilmadi, qayta urinish navbatda", ml_id)
            except Exception:  # noqa: BLE001 — Meta'ga baribir 200 qaytaramiz, aks holda qayta-qayta yuboradi
                log.exception("Meta lid %s ni navbatga qo'yib bo'lmadi", ml_id)
        return HttpResponse(status=200)


class TelegramWebhookView(APIView):
    """Telegram bot webhook. setWebhook'da secret_token = TELEGRAM_WEBHOOK_SECRET berilishi shart."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=None, responses={200: None})
    def post(self, request):
        secret = settings.TELEGRAM_WEBHOOK_SECRET
        if not secret or request.headers.get("X-Telegram-Bot-Api-Secret-Token") != secret:
            return HttpResponse(status=403)
        if isinstance(request.data, dict):
            services.handle_telegram_update(request.data)
        return HttpResponse(status=200)
