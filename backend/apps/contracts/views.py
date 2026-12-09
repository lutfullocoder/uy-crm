import django_filters as df
from django.db.models import Q
from django.http import FileResponse, Http404, HttpResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, parsers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.common.permissions import IsRopOrReadOnly
from apps.realty import services as realty_services
from apps.realty.services import visible_sales

from . import docx, services
from .models import Contract, ContractStatus, ContractTemplate, Payment, PaymentStatus
from .serializers import (ContractCancelSerializer, ContractCreateSerializer, ContractSerializer, ContractTemplateSerializer,
                          ContractUpdateSerializer, CustomScheduleSerializer, PaymentSerializer,
                          PlaceholderSerializer, RejectSerializer)

DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


class ContractTemplateViewSet(viewsets.ModelViewSet):
    """Shartnoma shablonlari (.docx). ROP yuklaydi; belgilar ro'yxati — placeholders."""

    queryset = ContractTemplate.objects.all()
    serializer_class = ContractTemplateSerializer
    permission_classes = [IsRopOrReadOnly]
    parser_classes = [parsers.MultiPartParser, parsers.FormParser, parsers.JSONParser]

    @extend_schema(responses=PlaceholderSerializer(many=True))
    @action(detail=False, pagination_class=None, filter_backends=[])
    def placeholders(self, request):
        return Response([{"key": k, "label": v} for k, v in services.PLACEHOLDER_HELP.items()])

    @extend_schema(responses={(200, DOCX_TYPE): OpenApiTypes.BINARY})
    @action(detail=True)
    def file(self, request, pk=None):
        """Yuklangan shablonni qayta yuklab olish (tahrirlash uchun)."""
        tpl = self.get_object()
        if not tpl.file:
            raise Http404
        return FileResponse(tpl.file.open("rb"), as_attachment=True, content_type=DOCX_TYPE,
                            filename=tpl.file.name.rsplit("/", 1)[-1])

    @extend_schema(responses={(200, DOCX_TYPE): OpenApiTypes.BINARY})
    @action(detail=False, url_path="default")
    def default(self, request):
        """Namuna shablon: shundan nusxa olib, o'z matningizni yozib yuklang."""
        resp = HttpResponse(docx.default_template(), content_type=DOCX_TYPE)
        resp["Content-Disposition"] = 'attachment; filename="shartnoma-namuna.docx"'
        return resp


class ContractFilter(df.FilterSet):
    status = df.MultipleChoiceFilter(choices=ContractStatus.choices)
    lead = df.NumberFilter()
    sale = df.NumberFilter()
    q = df.CharFilter(method="filter_q", label="Raqam yoki mijoz")
    debt = df.BooleanFilter(method="filter_debt", label="Muddati o'tgan qarzi bor")

    class Meta:
        model = Contract
        fields = []

    def filter_q(self, qs, name, value):
        return qs.filter(Q(number__icontains=value) | Q(client_name__icontains=value))

    def filter_debt(self, qs, name, value):
        from django.db.models import F
        from django.utils import timezone

        debtors = Contract.objects.filter(status=ContractStatus.SIGNED, schedule__due_date__lt=timezone.localdate(),
                                          schedule__paid_amount__lt=F("schedule__amount")).values("id")
        return qs.filter(id__in=debtors) if value else qs.exclude(id__in=debtors)


class ContractViewSet(viewsets.ModelViewSet):
    """Shartnomalar. Lid kartasi uchun: ?lead=<id>. Operator faqat ko'radi."""

    filterset_class = ContractFilter
    http_method_names = ["get", "post", "patch", "put", "delete"]
    ordering_fields = ["contract_date", "number", "price"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Contract.objects.none()
        return services.visible_contracts(self.request.user).prefetch_related("schedule")

    def get_serializer_class(self):
        return {"create": ContractCreateSerializer, "partial_update": ContractUpdateSerializer}.get(
            self.action, ContractSerializer)

    @extend_schema(request=ContractCreateSerializer, responses={201: ContractSerializer})
    def create(self, request):
        services.require_seller(request.user)
        s = ContractCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = dict(s.validated_data)
        sale = get_object_or_404(visible_sales(request.user), pk=d.pop("sale").pk)
        contract = services.create_contract(sale, request.user, **d)
        return Response(ContractSerializer(self._fresh(contract)).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        if not kwargs.get("partial"):
            return Response(status=status.HTTP_405_METHOD_NOT_ALLOWED)
        s = ContractUpdateSerializer(data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        contract = services.update_contract(self.get_object(), request.user, s.validated_data)
        return Response(ContractSerializer(self._fresh(contract)).data)

    @extend_schema(request=ContractUpdateSerializer, responses=ContractSerializer)
    def partial_update(self, request, *args, **kwargs):
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        services.delete_draft(self.get_object(), request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def _fresh(self, contract):
        return (Contract.objects.select_related("lead__contact", "sale__apartment__building__project")
                .prefetch_related("schedule", "lead__contact__phones").get(pk=contract.pk))

    @extend_schema(request=ContractCancelSerializer, responses=ContractSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Shartnomani bekor qilish = sotuvni bekor qilish (TZ: ROP tasdiqlaydi).
        Ofis menejeri so'rov yuboradi (`cancel_requested`), ROP so'rasa yoki tasdiqlasa —
        sotuv va shartnoma birga bekor bo'ladi. Loyiha holatidagini DELETE bilan o'chiring."""
        contract = self.get_object()
        if contract.status not in (ContractStatus.SIGNED, ContractStatus.DRAFT):
            raise ValidationError({"status": "Faqat amaldagi shartnoma bekor qilinadi."})
        s = ContractCancelSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        realty_services.request_cancel(contract.sale, request.user, reason=s.validated_data["reason"],
                                       refund_amount=s.validated_data.get("refund_amount"))
        return Response(ContractSerializer(self._fresh(contract)).data)

    @extend_schema(request=None, responses=ContractSerializer)
    @action(detail=True, methods=["post"])
    def sign(self, request, pk=None):
        return Response(ContractSerializer(self._fresh(services.sign_contract(self.get_object(), request.user))).data)

    @extend_schema(request=None, responses=ContractSerializer)
    @action(detail=True, methods=["post"])
    def generate(self, request, pk=None):
        """Shablondan Word fayl: mijoz, kvartira va grafik ma'lumoti o'zi to'ladi."""
        return Response(ContractSerializer(
            self._fresh(services.generate_document(self.get_object(), request.user))).data)

    @extend_schema(responses={(200, DOCX_TYPE): OpenApiTypes.BINARY})
    @action(detail=True)
    def document(self, request, pk=None):
        contract = self.get_object()
        if not contract.document:
            raise Http404
        return FileResponse(contract.document.open("rb"), as_attachment=True,
                            filename=contract.document.name.rsplit("/", 1)[-1])

    @extend_schema(request=CustomScheduleSerializer, responses=ContractSerializer)
    @action(detail=True, methods=["put"], url_path="schedule")
    def custom_schedule(self, request, pk=None):
        """Grafikni qo'lda tuzish (loyiha holatida). Jami shartnoma summasiga teng bo'lsin."""
        s = CustomScheduleSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        contract = services.set_custom_schedule(self.get_object(), s.validated_data["rows"], request.user)
        return Response(ContractSerializer(self._fresh(contract)).data)


class PaymentFilter(df.FilterSet):
    status = df.MultipleChoiceFilter(choices=PaymentStatus.choices)
    contract = df.NumberFilter()
    lead = df.NumberFilter(field_name="contract__lead")
    date_from = df.DateFilter(field_name="paid_at", lookup_expr="gte")
    date_to = df.DateFilter(field_name="paid_at", lookup_expr="lte")

    class Meta:
        model = Payment
        fields = []


class PaymentViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                     viewsets.GenericViewSet):
    """To'lovlar: ofis menejeri chek bilan kiritadi (multipart), ROP tasdiqlaydi yoki rad etadi."""

    serializer_class = PaymentSerializer
    filterset_class = PaymentFilter
    parser_classes = [parsers.MultiPartParser, parsers.FormParser, parsers.JSONParser]
    ordering_fields = ["paid_at", "amount", "created_at"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Payment.objects.none()
        return services.visible_payments(self.request.user)

    def create(self, request):
        services.require_seller(request.user)
        s = PaymentSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        contract = get_object_or_404(services.visible_contracts(request.user), pk=d["contract"].pk)
        payment = services.add_payment(contract, request.user, amount=d["amount"], paid_at=d["paid_at"],
                                       method=d.get("method", "cash"), receipt=d.get("receipt"),
                                       exchange_rate=d.get("exchange_rate"), note=d.get("note", ""))
        return Response(PaymentSerializer(payment).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return Response(PaymentSerializer(services.approve_payment(self.get_object(), request.user)).data)

    @extend_schema(request=RejectSerializer, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        s = RejectSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        return Response(PaymentSerializer(
            services.reject_payment(self.get_object(), request.user, s.validated_data["reason"])).data)

    @extend_schema(responses={(200, "application/octet-stream"): OpenApiTypes.BINARY})
    @action(detail=True)
    def receipt(self, request, pk=None):
        payment = self.get_object()
        if not payment.receipt:
            raise Http404
        return FileResponse(payment.receipt.open("rb"), filename=payment.receipt.name.rsplit("/", 1)[-1])
