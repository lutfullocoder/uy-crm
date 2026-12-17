from rest_framework import serializers

from apps.accounts.models import Role
from apps.configurator.models import ReferenceKind, StageKind
from apps.crm.services import default_pipeline

from .models import LeadForm, MetaLead, MetaPage


class RouteMixin(serializers.Serializer):
    """Yo'nalish: voronka → kirish etapi → mas'ul. Etap shu voronkaning faol ochiq etapi, mas'ul — faol operator."""

    def validate(self, attrs):
        attrs = super().validate(attrs)
        get = lambda k: attrs[k] if k in attrs else getattr(self.instance, k, None)  # noqa: E731
        pipeline, stage, user = get("pipeline"), get("stage"), get("responsible")
        if pipeline is not None and "pipeline" in attrs and not pipeline.is_active:
            raise serializers.ValidationError({"pipeline": "Voronka o'chirilgan."})
        if stage is not None:
            target = pipeline or default_pipeline()
            if stage.pipeline_id != target.id or not stage.is_active or stage.kind != StageKind.OPEN:
                raise serializers.ValidationError({"stage": "Kirish etapi tanlangan voronkaning faol ochiq etapi "
                                                            "bo'lishi kerak."})
        if user is not None and "responsible" in attrs and (user.role != Role.OPERATOR or not user.is_active):
            raise serializers.ValidationError({"responsible": "Mas'ul faol operator bo'lishi kerak."})
        return attrs


def _check_source(value):
    if value is not None and value.kind != ReferenceKind.SOURCE:
        raise serializers.ValidationError("Bu manba emas.")
    return value


class LeadFormSerializer(RouteMixin, serializers.ModelSerializer):
    submit_url = serializers.SerializerMethodField()

    class Meta:
        model = LeadForm
        fields = ["id", "name", "channel", "field_map", "source", "tags", "pipeline", "stage", "responsible",
                  "is_active", "token", "submit_url", "rows_url", "submissions",
                  "last_submission_at", "created_at"]
        read_only_fields = ["token", "submissions", "last_submission_at", "created_at"]

    rows_url = serializers.SerializerMethodField()

    def get_submit_url(self, obj) -> str:
        return f"/api/integrations/forms/{obj.token}/submit/"

    def get_rows_url(self, obj) -> str:
        return f"/api/integrations/forms/{obj.token}/rows/"

    def validate_field_map(self, value):
        from .services import SHEET_KEYS

        if not isinstance(value, dict) or len(value) > 60:
            raise serializers.ValidationError("Ustun → maydon ro'yxati (60 tagacha).")
        clean, targets = {}, []
        for header, target in value.items():
            header, target = str(header).strip()[:100], str(target or "").strip()
            if not header or not target:
                continue
            if target not in SHEET_KEYS and target != "skip" and not target.startswith("cf:"):
                raise serializers.ValidationError(f"«{header}»: noma'lum maydon «{target}».")
            if target != "skip" and target != "comment" and target in targets:
                raise serializers.ValidationError(f"«{target}» ikki ustunga moslangan.")
            targets.append(target)
            clean[header] = target
        return clean

    def validate(self, attrs):
        attrs = super().validate(attrs)
        channel = attrs.get("channel", getattr(self.instance, "channel", "site"))
        fmap = attrs.get("field_map", getattr(self.instance, "field_map", {}) or {})
        if channel == "sheets" and "phone" not in fmap.values():
            raise serializers.ValidationError({"field_map": "Telefon ustunini tanlang."})
        return attrs

    def validate_source(self, value):
        return _check_source(value)

    def validate_tags(self, value):
        if any(not t.is_active for t in value):
            raise serializers.ValidationError("O'chirilgan teg tanlangan.")
        return value


class FormSubmitSerializer(serializers.Serializer):
    """Sayt yuboradigan maydonlar. `website` — botlar uchun tuzoq (bo'sh bo'lishi kerak)."""

    phone = serializers.CharField(max_length=200)
    name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    comment = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    page_url = serializers.CharField(max_length=500, required=False, allow_blank=True)
    utm_source = serializers.CharField(max_length=200, required=False, allow_blank=True)
    utm_medium = serializers.CharField(max_length=200, required=False, allow_blank=True)
    utm_campaign = serializers.CharField(max_length=200, required=False, allow_blank=True)
    utm_content = serializers.CharField(max_length=200, required=False, allow_blank=True)
    utm_term = serializers.CharField(max_length=200, required=False, allow_blank=True)
    fields = serializers.DictField(child=serializers.CharField(allow_blank=True, max_length=500), required=False)
    telegram = serializers.CharField(max_length=100, required=False, allow_blank=True,
                                     help_text="Telegram username yoki ID (@ va t.me/ bo'lsa ham bo'ladi)")
    website = serializers.CharField(required=False, allow_blank=True)


class SheetRowSerializer(serializers.Serializer):
    row = serializers.DictField(child=serializers.CharField(allow_blank=True, max_length=2000),
                                help_text="{ustun sarlavhasi: qiymat}")
    external_id = serializers.CharField(max_length=120, required=False, allow_blank=True,
                                        help_text="Jadval va qator raqami — takror yuborilsa qayta ishlanmaydi")


class SheetRowsSerializer(serializers.Serializer):
    rows = SheetRowSerializer(many=True, max_length=100)


class SheetRowResultSerializer(serializers.Serializer):
    external_id = serializers.CharField()
    status = serializers.ChoiceField(choices=["ok", "duplicate", "error"])
    error = serializers.CharField(required=False)


class SheetRowsResultSerializer(serializers.Serializer):
    results = SheetRowResultSerializer(many=True)


class FormSubmitResultSerializer(serializers.Serializer):
    ok = serializers.BooleanField()


class MetaPageSerializer(RouteMixin, serializers.ModelSerializer):
    access_token = serializers.CharField(write_only=True, style={"input_type": "password"})
    has_token = serializers.SerializerMethodField()

    class Meta:
        model = MetaPage
        fields = ["id", "page_id", "name", "access_token", "has_token", "source", "pipeline", "stage",
                  "responsible", "is_active", "created_at"]
        read_only_fields = ["created_at"]

    def get_has_token(self, obj) -> bool:
        return bool(obj.access_token)

    def validate_source(self, value):
        return _check_source(value)


class MetaLeadSerializer(serializers.ModelSerializer):
    class Meta:
        model = MetaLead
        fields = ["id", "leadgen_id", "page_id", "form_id", "status", "error", "attempts", "lead", "created_at",
                  "processed_at"]
