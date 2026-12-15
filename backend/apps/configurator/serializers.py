from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import (
    CompanySettings, CustomField, Pipeline, Product, ReferenceItem, Script, Stage, StageRequirement, Tag, TaskType,
)

HEX_RE = r"^#[0-9A-Fa-f]{6}$"


class ColorMixin(serializers.Serializer):
    color = serializers.RegexField(HEX_RE, required=False, allow_blank=True,
                                   error_messages={"invalid": "Rang #RRGGBB ko'rinishida bo'lishi kerak."})


class CustomFieldSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomField
        fields = ["id", "name", "code", "field_type", "section", "group", "options",
                  "is_required", "access", "formula", "my_access", "order", "is_active"]

    my_access = serializers.SerializerMethodField(help_text="Joriy foydalanuvchi uchun: edit / view / hidden")

    def get_my_access(self, obj) -> str:
        request = self.context.get("request")
        return obj.access_for(getattr(getattr(request, "user", None), "role", ""))

    def validate_code(self, value):
        if self.instance and self.instance.code != value:
            raise serializers.ValidationError("Maydon kodi yaratilgandan keyin o'zgarmaydi.")
        return value

    def validate_field_type(self, value):
        if self.instance and self.instance.field_type != value:
            raise serializers.ValidationError("Maydon turi yaratilgandan keyin o'zgarmaydi (eski qiymatlar buziladi).")
        return value

    def validate(self, attrs):
        # qisman yangilashda ham to'liq tekshiruv
        kept = ("code", "field_type", "options", "section", "is_required", "access", "formula")
        instance = CustomField(**{**({f: getattr(self.instance, f) for f in kept} if self.instance else {}), **attrs})
        try:
            instance.clean()
        except Exception as exc:  # django ValidationError -> DRF
            raise serializers.ValidationError(getattr(exc, "message_dict", str(exc))) from None
        return attrs


class StageSerializer(ColorMixin, serializers.ModelSerializer):
    requirements = serializers.ListField(child=serializers.ChoiceField(StageRequirement.choices), required=False)
    required_fields = serializers.PrimaryKeyRelatedField(
        many=True, required=False, queryset=CustomField.objects.filter(is_active=True))

    class Meta:
        model = Stage
        fields = ["id", "pipeline", "name", "color", "kind", "instruction", "required_fields",
                  "requirements", "order", "is_active"]
        read_only_fields = ["is_active"]

    def validate_pipeline(self, value):
        if self.instance and self.instance.pipeline_id != value.id:
            raise serializers.ValidationError("Etapni boshqa voronkaga ko'chirib bo'lmaydi.")
        return value

    def validate_requirements(self, value):
        return list(dict.fromkeys(value))


class PipelineSerializer(serializers.ModelSerializer):
    stages = serializers.SerializerMethodField()

    class Meta:
        model = Pipeline
        fields = ["id", "name", "order", "is_active", "stages"]
        read_only_fields = ["is_active"]

    @extend_schema_field(StageSerializer(many=True))
    def get_stages(self, obj):
        stages = [s for s in obj.stages.all() if s.is_active]
        return StageSerializer(stages, many=True).data


class ReferenceItemSerializer(ColorMixin, serializers.ModelSerializer):
    class Meta:
        model = ReferenceItem
        fields = ["id", "kind", "name", "color", "order", "is_active"]


class TagSerializer(ColorMixin, serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name", "color", "order", "is_active"]


class ScriptSerializer(serializers.ModelSerializer):
    class Meta:
        model = Script
        fields = ["id", "title", "body", "stage", "order", "is_active"]


class TaskTypeSerializer(ColorMixin, serializers.ModelSerializer):
    class Meta:
        model = TaskType
        fields = ["id", "name", "color", "order", "is_active"]


class ProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ["id", "name", "price", "currency", "description", "order", "is_active"]


class ReorderSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.IntegerField(), allow_empty=False)
    pipeline = serializers.IntegerField(required=False, help_text="Etaplarni tartiblashda majburiy")


class ArchiveStageSerializer(serializers.Serializer):
    move_to = serializers.PrimaryKeyRelatedField(queryset=Stage.objects.all())


class CompanySettingsSerializer(serializers.ModelSerializer):
    stale_lead_days = serializers.IntegerField(min_value=1, max_value=365)
    booking_days = serializers.IntegerField(min_value=1, max_value=90)
    max_discount_percent = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=100)

    class Meta:
        model = CompanySettings
        fields = ["stale_lead_days", "booking_days", "max_discount_percent", "work_start", "work_end", "work_days",
                  "first_call_minutes", "task_reminder_minutes", "overdue_alert_minutes", "meeting_reminder_minutes",
                  "daily_report_time", "payment_reminder_days", "realty_enabled", "preset"]
        read_only_fields = ["preset"]

    def validate_work_days(self, value):
        if not isinstance(value, list) or any(not isinstance(d, int) or not 0 <= d <= 6 for d in value):
            raise serializers.ValidationError("0 dan 6 gacha sonlar ro'yxati.")
        return sorted(set(value))

    def validate(self, attrs):
        start = attrs.get("work_start", getattr(self.instance, "work_start", None))
        end = attrs.get("work_end", getattr(self.instance, "work_end", None))
        if start and end and start >= end:
            raise serializers.ValidationError({"work_end": "Ish tugashi boshlanishidan keyin bo'lsin."})
        return attrs
