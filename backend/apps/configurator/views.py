from django.db.models import Prefetch, Q
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import Role
from apps.common.permissions import IsRopOrReadOnly

from . import services
from .models import CompanySettings, CustomField, Pipeline, ReferenceItem, Script, Stage, Tag, TaskType
from .serializers import (
    ArchiveStageSerializer, CompanySettingsSerializer, CustomFieldSerializer, PipelineCreateSerializer,
    PipelineSerializer, ReferenceItemSerializer, ReorderSerializer, ScriptSerializer, StageSerializer, TagSerializer,
    TaskTypeSerializer,
)


@extend_schema_view(list=extend_schema(parameters=[OpenApiParameter(
    "include_inactive", str, enum=["1", "true"], description="ROP: o'chirilganlarni ham ko'rsatish")]))
class ConfigViewSet(viewsets.ModelViewSet):
    """Umumiy qoidalar: o'qish — hamma, o'zgartirish — ROP.
    DELETE haqiqiy o'chirmaydi, `is_active=False` qiladi. O'chirilganlarni faqat ROP
    `?include_inactive=1` bilan ko'radi va PATCH {"is_active": true} bilan tiklaydi."""

    permission_classes = [IsRopOrReadOnly]
    pagination_class = None
    model = None

    def get_queryset(self):
        qs = self.model.objects.all()
        include_inactive = self.request.query_params.get("include_inactive") in ("1", "true")
        if not (include_inactive and getattr(self.request.user, "role", None) == Role.ROP) and self.action == "list":
            qs = qs.filter(is_active=True)
        return qs

    def perform_destroy(self, instance):
        instance.is_active = False
        instance.save(update_fields=["is_active", "updated_at"])

    def reorder_scope(self, data) -> dict:
        return {}

    @extend_schema(request=ReorderSerializer, responses={204: None})
    @action(detail=False, methods=["post"])
    def reorder(self, request):
        ser = ReorderSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        services.reorder(self.model, ser.validated_data["ids"], **self.reorder_scope(ser.validated_data))
        return Response(status=status.HTTP_204_NO_CONTENT)


class PipelineViewSet(ConfigViewSet):
    model = Pipeline
    serializer_class = PipelineSerializer

    def get_queryset(self):
        return super().get_queryset().prefetch_related(
            "members",
            Prefetch("stages", queryset=Stage.objects.order_by("order", "id").prefetch_related("required_fields")))

    @extend_schema(request=PipelineCreateSerializer, responses={201: PipelineSerializer})
    def create(self, request, *args, **kwargs):
        """Yangi voronka: `template` (soha shabloni), `copy_from` (mavjud voronkadan nusxa) yoki bo'sh."""
        ser = PipelineCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        pipeline = services.create_pipeline(d["name"], template=d.get("template") or "", copy_from=d.get("copy_from"))
        data = PipelineSerializer(self.get_queryset().get(pk=pipeline.pk)).data
        return Response(data, status=status.HTTP_201_CREATED)

    def perform_destroy(self, instance):
        services.deactivate_pipeline(instance)


class StageViewSet(ConfigViewSet):
    model = Stage
    serializer_class = StageSerializer
    filterset_fields = ["pipeline", "kind"]

    def get_queryset(self):
        return super().get_queryset().select_related("pipeline").prefetch_related("required_fields")

    def reorder_scope(self, data):
        if "pipeline" not in data:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"pipeline": "Etaplarni tartiblash uchun voronka id kerak."})
        return {"pipeline_id": data["pipeline"]}

    def destroy(self, request, *args, **kwargs):
        return Response({"detail": "Etapni o'chirish uchun POST /stages/{id}/archive/ {\"move_to\": id} ishlating."},
                        status=status.HTTP_405_METHOD_NOT_ALLOWED)

    @extend_schema(request=ArchiveStageSerializer, responses=StageSerializer)
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        stage = self.get_object()
        ser = ArchiveStageSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        services.archive_stage(stage, ser.validated_data["move_to"], request.user)
        return Response(StageSerializer(stage).data)


class CustomFieldViewSet(ConfigViewSet):
    model = CustomField
    serializer_class = CustomFieldSerializer
    filterset_fields = ["section", "field_type"]

    @extend_schema(parameters=[OpenApiParameter("pipeline", int, description="Faqat shu voronka lidlarida "
                                                "ko'rinadigan maydonlar (bog'lanmaganlar + shu voronkaniki)")])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = super().get_queryset().prefetch_related("pipelines")
        hidden = services.hidden_field_codes(getattr(self.request.user, "role", ""))
        pipeline = self.request.query_params.get("pipeline")
        if self.action == "list" and pipeline and pipeline.isdigit():
            qs = qs.filter(id__in=services.fields_for_pipeline(int(pipeline)).values("id"))
        return qs.exclude(code__in=hidden)


class ReferenceItemViewSet(ConfigViewSet):
    model = ReferenceItem
    serializer_class = ReferenceItemSerializer
    filterset_fields = ["kind"]

    def reorder_scope(self, data):
        return {}


class TagViewSet(ConfigViewSet):
    """Teg yaratish — hamma xodim (lid kartasidagi "+ teg"); tahrirlash va o'chirish — ROP.
    Shu nomli faol teg bo'lsa yangisi yaratilmaydi, borligi qaytadi (200)."""

    model = Tag
    serializer_class = TagSerializer

    def get_permissions(self):
        if self.action == "create":
            return [IsAuthenticated()]
        return super().get_permissions()

    @extend_schema(responses={201: TagSerializer, 200: TagSerializer})
    def create(self, request, *args, **kwargs):
        name = str(request.data.get("name", "")).strip()
        existing = Tag.objects.filter(name__iexact=name).first() if name else None
        if existing is not None:
            if not existing.is_active:
                if request.user.role != Role.ROP:
                    raise ValidationError({"name": "Bu teg o'chirilgan. ROP sozlamalarda tiklashi mumkin."})
                existing.is_active = True
                existing.save(update_fields=["is_active", "updated_at"])
            return Response(TagSerializer(existing).data)
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        extra = {} if request.user.role == Role.ROP else {"is_active": True, "order": 0}
        ser.save(**extra)
        return Response(ser.data, status=status.HTTP_201_CREATED)


class ScriptViewSet(ConfigViewSet):
    """Suhbat skriptlari. O'qish — hamma, o'zgartirish — ROP.
    Lid kartasi uchun: ?for_stage=<etap id> — shu etapniki va umumiylari."""

    model = Script
    serializer_class = ScriptSerializer
    filterset_fields = ["stage"]

    @extend_schema(parameters=[OpenApiParameter("for_stage", int)])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = super().get_queryset()
        for_stage = self.request.query_params.get("for_stage", "")
        if for_stage.isdigit():
            qs = qs.filter(Q(stage_id=int(for_stage)) | Q(stage__isnull=True))
        return qs


class TaskTypeViewSet(ConfigViewSet):
    model = TaskType
    serializer_class = TaskTypeSerializer


class CompanySettingsView(viewsets.GenericViewSet):
    """GET/PATCH /config/settings/ — umumiy sozlamalar (o'zgartirish — ROP)."""

    permission_classes = [IsRopOrReadOnly]
    serializer_class = CompanySettingsSerializer
    queryset = CompanySettings.objects.none()

    @extend_schema(responses=CompanySettingsSerializer)
    def retrieve_settings(self, request):
        return Response(self.get_serializer(CompanySettings.get()).data)

    @extend_schema(request=CompanySettingsSerializer, responses=CompanySettingsSerializer)
    def partial_update_settings(self, request):
        ser = self.get_serializer(CompanySettings.get(), data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)
