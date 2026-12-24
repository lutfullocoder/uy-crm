from decimal import Decimal

from django.db import IntegrityError
from django.http import HttpResponse
from django.db.models import Count, Prefetch, Q, Sum
from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, parsers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.accounts.models import Role
from apps.configurator.models import Pipeline, Stage, Tag
from apps.configurator.services import hidden_field_codes

from . import excel, services
from .filters import LeadFilter
from .models import Contact, ContactPhone, Currency, Lead
from .serializers import (
    AddPhoneSerializer, BulkResultSerializer, BulkSerializer, ContactListSerializer, LeadCreateSerializer,
    LeadImportResultSerializer, LeadImportSerializer, LeadMergeSerializer, LeadMoveSerializer, LeadPipelineSerializer,
    LeadSerializer, LeadUpdateSerializer, PhoneCheckSerializer, PipelineCountSerializer, StageHistorySerializer,
    StageSummarySerializer, TagCountSerializer,
)


XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _only_rop(user):
    if user.role != Role.ROP:
        raise PermissionDenied("Import faqat ROP uchun.")


class LeadViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                  mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Lidlar. Har kim faqat o'z doirasini ko'radi (services.visible_leads).
    O'chirish va birlashtirish — faqat ROP; bron/sotuv/shartnomasi bor lid o'chirilmaydi."""

    serializer_class = LeadSerializer
    filterset_class = LeadFilter
    ordering_fields = ["created_at", "stage_changed_at", "last_activity_at", "amount"]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Lead.objects.none()
        qs = services.visible_leads(self.request.user)
        qs = services.annotate_state(qs)
        return qs.select_related("contact", "stage", "responsible", "office_manager", "source",
                                 "loss_reason").prefetch_related("tags", "contact__phones")

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        if self.request and self.request.user.is_authenticated:
            ctx["hidden_codes"] = hidden_field_codes(self.request.user.role)
        return ctx

    def _out(self, lead, code=status.HTTP_200_OK):
        # Amaldan keyin lid xodim doirasidan chiqib ketgan bo'lishi mumkin — shunda ham javob qaytadi.
        lead = self.get_queryset().filter(pk=lead.pk).first() or \
            services.annotate_state(Lead.objects.filter(pk=lead.pk)).get()
        return Response(LeadSerializer(lead, context=self.get_serializer_context()).data, status=code)

    @extend_schema(request=LeadCreateSerializer, responses={201: LeadSerializer, 200: LeadSerializer})
    def create(self, request, *args, **kwargs):
        ser = LeadCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = dict(ser.validated_data)
        user = request.user
        responsible = data.pop("responsible", None)
        if responsible is not None and user.role != Role.ROP:
            raise PermissionDenied("Mas'ulni faqat ROP tanlaydi.")
        if user.role == Role.OPERATOR:
            responsible = user
        office_manager = user if user.role == Role.OFFICE_MANAGER else None
        if user.role == Role.OFFICE_MANAGER and not data.get("source"):
            raise ValidationError({"source": "Ofisga o'zi kelgan mijoz uchun manbani tanlang."})
        if responsible is not None and (responsible.role != Role.OPERATOR or not responsible.is_active):
            raise ValidationError({"responsible": "Bu xodim operator emas yoki o'chirilgan."})

        kwargs = dict(phone=data["phone"], name=data.get("name", ""), source=data.get("source"),
                      pipeline=data.get("pipeline"), campaign=data.get("campaign", ""),
                      custom_data=data.get("custom_data"), responsible=responsible,
                      office_manager=office_manager, created_by=user, role=user.role)
        try:
            lead, created = services.intake_lead(**kwargs)
        except IntegrityError:  # bir vaqtda ikki marta yuborilgan bir xil raqam
            lead, created = services.intake_lead(**kwargs)
        if not created and not services.visible_leads(user).filter(pk=lead.pk).exists():
            return Response({"detail": "Bu raqam bazada bor va boshqa xodimga biriktirilgan.",
                             "lead_id": lead.id}, status=status.HTTP_409_CONFLICT)
        return self._out(lead, status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @extend_schema(request=LeadUpdateSerializer, responses=LeadSerializer)
    def partial_update(self, request, *args, **kwargs):
        lead = self.get_object()
        ser = LeadUpdateSerializer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        services.update_lead(lead, ser.validated_data, request.user)
        return self._out(lead)

    def update(self, request, *args, **kwargs):
        if not kwargs.get("partial"):
            return Response({"detail": "PATCH ishlating."}, status=status.HTTP_405_METHOD_NOT_ALLOWED)
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        services.delete_lead(self.get_object(), request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(request=LeadMergeSerializer, responses=LeadSerializer)
    @action(detail=True, methods=["post"])
    def merge(self, request, pk=None):
        """Dublikatni shu lidga qo'shadi (`source` o'chadi, lentasi shu yerda qoladi)."""
        target = self.get_object()
        ser = LeadMergeSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        source = get_object_or_404(services.visible_leads(request.user), pk=ser.validated_data["source"])
        lead = services.merge_leads(target, source, request.user)
        return Response(LeadSerializer(self.get_queryset().get(pk=lead.pk), context=self.get_serializer_context()).data)

    @extend_schema(request=LeadMoveSerializer, responses=LeadSerializer)
    @action(detail=True, methods=["post"])
    def move(self, request, pk=None):
        """Etapga o'tkazish (kanbanda sudrash). Majburiy maydonlarni shu so'rovda yuborish mumkin."""
        lead = self.get_object()
        ser = LeadMoveSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = dict(ser.validated_data)
        stage = data.pop("stage")
        extras = {k: data.pop(k) for k in ("task", "note", "meeting", "booking", "sale") if k in data}
        services.move_lead(lead, stage, request.user, data, extras)
        return self._out(lead)

    @extend_schema(request=LeadPipelineSerializer, responses=LeadSerializer)
    @action(detail=True, methods=["post"], url_path="change-pipeline")
    def change_pipeline(self, request, pk=None):
        """Boshqa voronkaga ko'chirish (ROP): lid yangi voronkaning birinchi ochiq etapiga tushadi."""
        lead = self.get_object()
        ser = LeadPipelineSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        services.change_pipeline(lead, ser.validated_data["pipeline"], request.user)
        return self._out(lead)

    @extend_schema(responses=StageHistorySerializer(many=True))
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        lead = self.get_object()
        qs = lead.stage_history.select_related("from_stage", "to_stage", "changed_by")
        return Response(StageHistorySerializer(qs, many=True).data)

    @extend_schema(parameters=[OpenApiParameter("phone", str, required=True)], responses=PhoneCheckSerializer)
    @action(detail=False, methods=["get"], url_path="check-phone")
    def check_phone(self, request):
        """Takror raqam ogohlantirishi (TZ 12): qaysi mijoz, qaysi etapda."""
        phone = services.clean_phone(request.query_params.get("phone", ""))
        lead = services.find_lead_by_phone(phone)
        if lead is None:
            return Response({"exists": False, "lead_id": None, "contact_name": "", "stage": "",
                             "responsible": "", "can_open": False})
        return Response({
            "exists": True, "lead_id": lead.id, "contact_name": lead.contact.full_name,
            "stage": lead.stage.name, "responsible": str(lead.responsible) if lead.responsible else "",
            "can_open": services.visible_leads(request.user).filter(pk=lead.pk).exists(),
        })

    @extend_schema(parameters=[OpenApiParameter("pipeline", int, required=True)],
                   responses=StageSummarySerializer(many=True))
    @action(detail=False, methods=["get"], pagination_class=None, filter_backends=[DjangoFilterBackend])
    def summary(self, request):
        """Kanban ustunlari tepasidagi son va summa. Filtrlar ham ta'sir qiladi."""
        pipeline = request.query_params.get("pipeline")
        if not (pipeline and pipeline.isdigit()):
            raise ValidationError({"pipeline": "Voronka id kerak."})
        qs = self.filter_queryset(self.get_queryset()).filter(pipeline_id=int(pipeline))
        rows = {r["stage"]: r for r in qs.order_by().values("stage").annotate(
            count=Count("id", distinct=True),
            amount_usd=Sum("amount", filter=Q(currency=Currency.USD)),
            amount_uzs=Sum("amount", filter=Q(currency=Currency.UZS)),
        )}
        stages = Stage.objects.filter(pipeline_id=int(pipeline), is_active=True).order_by("order", "id")
        zero = Decimal("0")
        return Response(StageSummarySerializer([{
            "stage": s.id,
            "count": rows.get(s.id, {}).get("count", 0),
            "amount_usd": rows.get(s.id, {}).get("amount_usd") or zero,
            "amount_uzs": rows.get(s.id, {}).get("amount_uzs") or zero,
        } for s in stages], many=True).data)

    @extend_schema(responses=PipelineCountSerializer(many=True))
    @action(detail=False, methods=["get"], url_path="pipeline-counts", pagination_class=None, filter_backends=[])
    def pipeline_counts(self, request):
        """Menyudagi har voronka yonidagi son: xodim ko'ra oladigan ochiq lidlar. Filtrlar ta'sir qilmaydi.
        Lidi yo'q faol voronkalar ham 0 bilan qaytadi."""
        rows = dict(services.visible_leads(request.user).filter(closed_at__isnull=True).order_by()
                    .values_list("pipeline").annotate(n=Count("id")))
        pipelines = Pipeline.objects.filter(is_active=True).order_by("order", "id")
        return Response(PipelineCountSerializer([{"pipeline": p.id, "open": rows.get(p.id, 0)} for p in pipelines],
                                                many=True).data)

    @extend_schema(responses=TagCountSerializer(many=True))
    @action(detail=False, methods=["get"], url_path="tag-counts", pagination_class=None,
            filter_backends=[DjangoFilterBackend])
    def tag_counts(self, request):
        """Filtr panelidagi har teg yonidagi son: joriy filtrlar va xodim doirasidagi lidlar.
        Lidi yo'q faol teglar ham 0 bilan qaytadi."""
        qs = self.filter_queryset(self.get_queryset())
        rows = dict(Tag.objects.filter(leads__in=qs.order_by().values("id")).order_by()
                    .values_list("id").annotate(n=Count("leads", distinct=True)))
        tags = Tag.objects.filter(is_active=True).order_by("order", "id")
        return Response(TagCountSerializer([{"tag": t.id, "count": rows.get(t.id, 0)} for t in tags],
                                           many=True).data)

    @extend_schema(request=BulkSerializer, responses=BulkResultSerializer)
    @action(detail=False, methods=["post"])
    def bulk(self, request):
        ser = BulkSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        qs = services.visible_leads(request.user).filter(id__in=d["ids"])
        if d["action"] == "move":
            n, failed = services.bulk_move(qs, d["stage"], request.user)
            return Response({"updated": n, "failed": failed})
        if d["action"] in ("assign", "assign_office"):
            n = services.reassign_leads(qs, d["user"], request.user, as_office=d["action"] == "assign_office")
        else:
            n = services.bulk_tag(qs, d["tag"], request.user, add=d["action"] == "add_tag")
        return Response({"updated": n})

    @extend_schema(responses={(200, XLSX): bytes})
    @action(detail=False, methods=["get"], url_path="import-template")
    def import_template(self, request):
        """Lidlar importi uchun namuna Excel (qo'shimcha maydonlar ustunlari bilan)."""
        _only_rop(request.user)
        resp = HttpResponse(excel.template_bytes(), content_type=XLSX)
        resp["Content-Disposition"] = 'attachment; filename="lidlar_shablon.xlsx"'
        return resp

    @extend_schema(request={"multipart/form-data": LeadImportSerializer}, responses=LeadImportResultSerializer)
    @action(detail=False, methods=["post"], url_path="import", parser_classes=[parsers.MultiPartParser])
    def import_leads(self, request):
        """Eski bazani Excel'dan yuklash (faqat ROP). Avval dry_run=true bilan tekshiring.
        Bazada bor raqam o'tkazib yuboriladi; biror qatorda xato bo'lsa hech narsa saqlanmaydi (400)."""
        _only_rop(request.user)
        ser = LeadImportSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            result = excel.import_leads(ser.validated_data["file"], request.user,
                                        dry_run=ser.validated_data["dry_run"],
                                        pipeline=ser.validated_data.get("pipeline"))
        except ValueError as exc:
            raise ValidationError({"file": str(exc)}) from None
        code = status.HTTP_400_BAD_REQUEST if result["errors"] else status.HTTP_200_OK
        return Response(LeadImportResultSerializer(result).data, status=code)


class ContactViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin,
                     viewsets.GenericViewSet):
    """Mijozlar bazasi. Faqat o'zi ko'ra oladigan lidlarning mijozlari."""

    serializer_class = ContactListSerializer
    search_fields = ["full_name", "phones__phone"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Contact.objects.none()
        user = self.request.user
        leads = services.visible_leads(user).select_related("stage").order_by("-updated_at")
        qs = Contact.objects.prefetch_related(
            "phones", Prefetch("leads", queryset=leads, to_attr="visible_leads")
        ).order_by("-created_at")
        if user.role == Role.ROP:
            return qs
        return qs.filter(id__in=services.visible_leads(user).values("contact_id"))

    @extend_schema(request=AddPhoneSerializer, responses=ContactListSerializer)
    @action(detail=True, methods=["post"], url_path="phones")
    def add_phone(self, request, pk=None):
        contact = self.get_object()
        ser = AddPhoneSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        phone = services.clean_phone(ser.validated_data["phone"])
        other = ContactPhone.objects.filter(phone=phone).exclude(contact=contact).first()
        if other:
            return Response({"detail": "Bu raqam boshqa mijozda bor.", "contact_id": other.contact_id},
                            status=status.HTTP_409_CONFLICT)
        ContactPhone.objects.get_or_create(contact=contact, phone=phone)
        return Response(ContactListSerializer(get_object_or_404(self.get_queryset(), pk=contact.pk)).data)
