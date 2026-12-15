from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.realty.models import DealStatus, Sale

from . import services
from .models import Contract, ContractTemplate, Payment, ScheduleItem


class ContractTemplateSerializer(serializers.ModelSerializer):
    file = serializers.FileField(write_only=True)
    file_name = serializers.SerializerMethodField(help_text="Yuklab olish: GET /contract-templates/{id}/file/")
    placeholders = serializers.SerializerMethodField()

    class Meta:
        model = ContractTemplate
        fields = ["id", "name", "file", "file_name", "project", "is_active", "placeholders", "updated_at"]
        read_only_fields = ["updated_at"]

    def get_file_name(self, obj) -> str:
        return obj.file.name.rsplit("/", 1)[-1] if obj.file else ""

    def get_placeholders(self, obj) -> list[str]:
        try:
            with obj.file.open("rb") as f:
                from .docx import placeholders_in

                return sorted(placeholders_in(f.read()))
        except (OSError, ValueError):
            return []

    def validate_file(self, f):
        services.validate_template_file(f)
        return f


class PlaceholderSerializer(serializers.Serializer):
    key = serializers.CharField()
    label = serializers.CharField()


class ScheduleItemSerializer(serializers.ModelSerializer):
    remaining = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    state = serializers.SerializerMethodField()

    class Meta:
        model = ScheduleItem
        fields = ["id", "number", "due_date", "amount", "paid_amount", "remaining", "state"]

    def get_state(self, obj) -> str:
        from django.utils import timezone

        if obj.paid_amount >= obj.amount:
            return "paid"
        if obj.due_date < timezone.localdate():
            return "overdue"
        return "partial" if obj.paid_amount > 0 else "upcoming"


class TotalsSerializer(serializers.Serializer):
    paid = serializers.CharField()
    pending = serializers.CharField()
    remaining = serializers.CharField()
    overdue = serializers.CharField()
    next_due_date = serializers.DateField(allow_null=True)
    next_due_amount = serializers.CharField(allow_null=True)


class ContractSerializer(serializers.ModelSerializer):
    apartment = serializers.SerializerMethodField()
    client_phone = serializers.SerializerMethodField(help_text="Mijozning asosiy telefoni")
    has_document = serializers.SerializerMethodField()
    cancel_requested = serializers.SerializerMethodField(
        help_text="Sotuvni bekor qilish so'ralgan, ROP tasdig'i kutilmoqda")
    totals = serializers.SerializerMethodField()
    schedule = ScheduleItemSerializer(many=True, read_only=True)

    class Meta:
        model = Contract
        fields = ["id", "number", "sale", "lead", "status", "contract_date", "price", "currency", "down_payment",
                  "months", "first_due_date", "client_name", "client_passport", "client_passport_issued",
                  "client_birth_date", "client_address", "template", "note", "apartment", "client_phone",
                  "has_document", "cancel_requested", "document_generated_at", "signed_at", "completed_at",
                  "cancelled_at", "cancel_reason",
                  "totals", "schedule", "created_at"]
        read_only_fields = ["number", "lead", "status", "price", "currency", "document_generated_at", "signed_at",
                            "completed_at", "cancelled_at", "cancel_reason", "created_at"]

    def get_apartment(self, obj) -> str:
        """Nomi tarixiy: kvartira yoki mahsulot (kurs) nomi."""
        from apps.realty.services import deal_subject

        return deal_subject(obj.sale)

    def get_has_document(self, obj) -> bool:
        return bool(obj.document)

    def get_client_phone(self, obj) -> str:
        phones = list(obj.lead.contact.phones.all())  # prefetch bilan keladi
        primary = next((p for p in phones if p.is_primary), phones[0] if phones else None)
        return primary.phone if primary else ""

    def get_cancel_requested(self, obj) -> bool:
        sale = obj.sale
        return sale.status == DealStatus.ACTIVE and sale.cancel_requested_at is not None

    @extend_schema_field(TotalsSerializer)
    def get_totals(self, obj):
        return TotalsSerializer(services.totals(obj)).data


class ContractCancelSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300)
    refund_amount = serializers.DecimalField(max_digits=18, decimal_places=2, required=False, allow_null=True,
                                             min_value=0, help_text="Mijozga qaytariladigan summa")


class ContractCreateSerializer(serializers.ModelSerializer):
    months = serializers.IntegerField(min_value=0, max_value=120)
    # unique tekshiruvi servisda: aks holda begona sotuvda shartnoma borligi ruxsatdan oldin bilinib qoladi
    sale = serializers.PrimaryKeyRelatedField(queryset=Sale.objects.all())

    class Meta:
        model = Contract
        fields = ["sale", "contract_date", "down_payment", "months", "first_due_date", "client_name",
                  "client_passport", "client_passport_issued", "client_birth_date", "client_address", "template",
                  "note"]
        extra_kwargs = {"contract_date": {"required": False}, "client_name": {"required": False}}


class ContractUpdateSerializer(serializers.ModelSerializer):
    months = serializers.IntegerField(min_value=0, max_value=120, required=False)

    class Meta:
        model = Contract
        fields = ["contract_date", "down_payment", "months", "first_due_date", "client_name", "client_passport",
                  "client_passport_issued", "client_birth_date", "client_address", "template", "note"]


class ScheduleRowSerializer(serializers.Serializer):
    due_date = serializers.DateField()
    amount = serializers.DecimalField(max_digits=18, decimal_places=2, min_value=0)


class CustomScheduleSerializer(serializers.Serializer):
    rows = ScheduleRowSerializer(many=True)


class PaymentSerializer(serializers.ModelSerializer):
    has_receipt = serializers.SerializerMethodField()
    contract_number = serializers.CharField(source="contract.number", read_only=True)
    created_by_name = serializers.SerializerMethodField()
    receipt = serializers.FileField(write_only=True, required=False)

    class Meta:
        model = Payment
        fields = ["id", "contract", "contract_number", "amount", "currency", "paid_at", "method", "exchange_rate",
                  "note", "receipt", "has_receipt", "status", "created_by", "created_by_name", "reviewed_by",
                  "reviewed_at", "reject_reason", "created_at"]
        read_only_fields = ["currency", "status", "created_by", "reviewed_by", "reviewed_at", "reject_reason",
                            "created_at"]

    def get_has_receipt(self, obj) -> bool:
        return bool(obj.receipt)

    def get_created_by_name(self, obj) -> str:
        return str(obj.created_by) if obj.created_by_id else ""


class RejectSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300)
