from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.models import User
from apps.configurator.models import Pipeline, ReferenceItem, Stage, Tag

from .models import Contact, Currency, Lead, Quality, StageHistory
from .services import LeadState


class UserRefSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="get_full_name")

    class Meta:
        model = User
        fields = ["id", "full_name"]


class RefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class TagRefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name", "color"]


class StageRefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Stage
        fields = ["id", "name", "color", "kind"]


class ContactSerializer(serializers.ModelSerializer):
    phones = serializers.SlugRelatedField(many=True, read_only=True, slug_field="phone")

    class Meta:
        model = Contact
        fields = ["id", "full_name", "phones", "created_at"]
        read_only_fields = ["created_at"]


class ContactLeadSerializer(serializers.ModelSerializer):
    stage = StageRefSerializer(read_only=True)

    class Meta:
        model = Lead
        fields = ["id", "stage", "updated_at"]


class ContactListSerializer(ContactSerializer):
    """Mijozlar sahifasi: mijoz + foydalanuvchi ko'ra oladigan lidlari (yangisi birinchi)."""

    leads = serializers.SerializerMethodField()

    class Meta(ContactSerializer.Meta):
        fields = [*ContactSerializer.Meta.fields, "leads"]

    @extend_schema_field(ContactLeadSerializer(many=True))
    def get_leads(self, obj):
        return ContactLeadSerializer(getattr(obj, "visible_leads", []), many=True).data


class LeadSerializer(serializers.ModelSerializer):
    contact = ContactSerializer(read_only=True)
    stage = StageRefSerializer(read_only=True)
    responsible = UserRefSerializer(read_only=True)
    office_manager = UserRefSerializer(read_only=True)
    source = RefSerializer(read_only=True)
    loss_reason = RefSerializer(read_only=True)
    tags = TagRefSerializer(many=True, read_only=True)
    state = serializers.ChoiceField(choices=LeadState.CHOICES, read_only=True)
    has_open_task = serializers.BooleanField(read_only=True, help_text="false — 'vazifasiz lid' qizil belgisi")
    next_task_due = serializers.DateTimeField(read_only=True, allow_null=True,
                                              help_text="Eng yaqin ochiq vazifa muddati (o'tgani ham)")
    has_future_task = serializers.BooleanField(
        read_only=True, help_text="Muddati hali kelmagan ochiq vazifa bor — etapning 'vazifa' sharti bajarilgan")
    name = serializers.CharField(source="contact.full_name", read_only=True,
                                 help_text="Mijoz ismi (contact.full_name). PATCH/move dagi `name` shuni o'zgartiradi")
    days_in_stage = serializers.SerializerMethodField()
    custom_data = serializers.SerializerMethodField()

    class Meta:
        model = Lead
        fields = [
            "id", "name", "contact", "pipeline", "stage", "state", "has_open_task", "next_task_due",
            "has_future_task", "responsible", "office_manager", "source",
            "campaign", "utm", "amount", "currency", "quality", "loss_reason", "loss_comment", "custom_data",
            "tags", "days_in_stage", "stage_changed_at", "last_activity_at", "returned_at", "repeat_count",
            "closed_at", "created_at", "updated_at",
        ]

    @extend_schema_field(serializers.IntegerField())
    def get_days_in_stage(self, obj):
        return (timezone.now() - obj.stage_changed_at).days

    @extend_schema_field(serializers.DictField())
    def get_custom_data(self, obj):
        hidden = self.context.get("hidden_codes", set())
        return {k: v for k, v in obj.custom_data.items() if k not in hidden}


class LeadCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=200)
    pipeline = serializers.PrimaryKeyRelatedField(queryset=Pipeline.objects.all(), required=False)
    source = serializers.PrimaryKeyRelatedField(queryset=ReferenceItem.objects.all(), required=False,
                                                allow_null=True)
    campaign = serializers.CharField(max_length=200, required=False, allow_blank=True)
    custom_data = serializers.DictField(required=False)
    responsible = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), required=False,
                                                     allow_null=True, help_text="Faqat ROP beradi")


class LeadUpdateSerializer(serializers.Serializer):
    """Faqat yuborilgan maydonlar o'zgaradi. Etap bu yerda emas — POST /leads/{id}/move/."""

    name = serializers.CharField(max_length=200, required=False, allow_blank=True,
                                 help_text="Mijoz ismi (contact.full_name)")
    amount = serializers.DecimalField(max_digits=18, decimal_places=2, required=False, allow_null=True,
                                      min_value=0)
    currency = serializers.ChoiceField(Currency.choices, required=False)
    quality = serializers.ChoiceField(Quality.choices, required=False, allow_blank=True)
    loss_reason = serializers.PrimaryKeyRelatedField(queryset=ReferenceItem.objects.all(), required=False,
                                                     allow_null=True)
    loss_comment = serializers.CharField(required=False, allow_blank=True)
    campaign = serializers.CharField(max_length=200, required=False, allow_blank=True)
    source = serializers.PrimaryKeyRelatedField(queryset=ReferenceItem.objects.all(), required=False,
                                                allow_null=True)
    responsible = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), required=False,
                                                     allow_null=True)
    office_manager = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), required=False,
                                                        allow_null=True)
    custom_data = serializers.DictField(required=False)
    base_custom_data = serializers.DictField(
        required=False, help_text="Tahrir boshlangandagi qiymatlar {kod: qiymat}. Shu orada boshqa xodim "
                                  "o'zgartirgan bo'lsa 409 va `conflicts` qaytadi (ma'lumot ustiga yozilmaydi).")
    tags = serializers.PrimaryKeyRelatedField(queryset=Tag.objects.filter(is_active=True), many=True,
                                              required=False)


class LeadMoveSerializer(LeadUpdateSerializer):
    stage = serializers.PrimaryKeyRelatedField(queryset=Stage.objects.all())
    task = serializers.SerializerMethodField()  # get_fields() da almashtiriladi
    note = serializers.CharField(required=False, allow_blank=True, help_text="O'tish bilan birga yoziladigan izoh")

    def get_fields(self):
        from apps.activity.serializers import MoveTaskSerializer  # aylana importdan qochish
        from apps.meetings.serializers import MoveMeetingSerializer
        from apps.realty.serializers import MoveBookingSerializer, MoveSaleSerializer

        fields = super().get_fields()
        fields["task"] = MoveTaskSerializer(required=False, help_text="O'tish bilan birga qo'yiladigan vazifa")
        fields["meeting"] = MoveMeetingSerializer(required=False,
                                                  help_text="O'tish bilan birga belgilanadigan uchrashuv")
        fields["booking"] = MoveBookingSerializer(required=False, help_text="O'tish bilan birga bron")
        fields["sale"] = MoveSaleSerializer(required=False, help_text="O'tish bilan birga sotuv")
        return fields


class BulkSerializer(serializers.Serializer):
    ACTIONS = [("assign", "Mas'ul operatorni almashtirish"), ("assign_office", "Ofis menejerini almashtirish"),
               ("add_tag", "Teg qo'shish"), ("remove_tag", "Tegni olib tashlash"), ("move", "Etapni o'zgartirish")]
    ids = serializers.ListField(child=serializers.IntegerField(), allow_empty=False, max_length=1000)
    action = serializers.ChoiceField(ACTIONS)
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), required=False)
    tag = serializers.PrimaryKeyRelatedField(queryset=Tag.objects.filter(is_active=True), required=False)
    stage = serializers.PrimaryKeyRelatedField(queryset=Stage.objects.filter(is_active=True), required=False)

    def validate(self, attrs):
        if attrs["action"].startswith("assign") and "user" not in attrs:
            raise serializers.ValidationError({"user": "Xodimni tanlang."})
        if attrs["action"].endswith("tag") and "tag" not in attrs:
            raise serializers.ValidationError({"tag": "Tegni tanlang."})
        if attrs["action"] == "move" and "stage" not in attrs:
            raise serializers.ValidationError({"stage": "Etapni tanlang."})
        return attrs


class StageHistorySerializer(serializers.ModelSerializer):
    from_stage = StageRefSerializer(read_only=True)
    to_stage = StageRefSerializer(read_only=True)
    changed_by = UserRefSerializer(read_only=True)

    class Meta:
        model = StageHistory
        fields = ["id", "from_stage", "to_stage", "changed_by", "changed_at", "seconds_in_previous", "note"]


class PhoneCheckSerializer(serializers.Serializer):
    exists = serializers.BooleanField()
    lead_id = serializers.IntegerField(allow_null=True)
    contact_name = serializers.CharField(allow_blank=True)
    stage = serializers.CharField(allow_blank=True)
    responsible = serializers.CharField(allow_blank=True)
    can_open = serializers.BooleanField()


class BulkFailureSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    detail = serializers.CharField()


class BulkResultSerializer(serializers.Serializer):
    updated = serializers.IntegerField()
    failed = BulkFailureSerializer(many=True, required=False,
                                   help_text="Etapga o'tmagan lidlar va sababi (majburiy shart yetishmaydi)")


class LeadImportSerializer(serializers.Serializer):
    file = serializers.FileField()
    dry_run = serializers.BooleanField(required=False, default=False)
    pipeline = serializers.PrimaryKeyRelatedField(
        queryset=Pipeline.objects.filter(is_active=True), required=False, allow_null=True,
        help_text="Lidlar tushadigan voronka. Berilmasa — birinchi faol voronka")


class LeadImportSkipSerializer(serializers.Serializer):
    row = serializers.IntegerField()
    phone = serializers.CharField()
    reason = serializers.CharField()


class LeadImportErrorSerializer(serializers.Serializer):
    row = serializers.IntegerField()
    error = serializers.CharField()


class LeadImportResultSerializer(serializers.Serializer):
    created = serializers.IntegerField()
    total_rows = serializers.IntegerField()
    dry_run = serializers.BooleanField()
    skipped = LeadImportSkipSerializer(many=True)
    errors = LeadImportErrorSerializer(many=True)


class TagCountSerializer(serializers.Serializer):
    tag = serializers.IntegerField()
    count = serializers.IntegerField()


class PipelineCountSerializer(serializers.Serializer):
    pipeline = serializers.IntegerField()
    open = serializers.IntegerField(help_text="Ochiq (yopilmagan) lidlar, xodim doirasida")


class StageSummarySerializer(serializers.Serializer):
    stage = serializers.IntegerField()
    count = serializers.IntegerField()
    amount_usd = serializers.DecimalField(max_digits=20, decimal_places=2)
    amount_uzs = serializers.DecimalField(max_digits=20, decimal_places=2)


class AddPhoneSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=200)


class LeadPipelineSerializer(serializers.Serializer):
    pipeline = serializers.PrimaryKeyRelatedField(queryset=Pipeline.objects.filter(is_active=True))


class LeadMergeSerializer(serializers.Serializer):
    source = serializers.IntegerField(help_text="Qo'shiladigan (o'chadigan) lid id'si")
