from rest_framework import serializers

from apps.configurator.models import ReferenceKind
from apps.dashboard.serializers import (DashboardQuerySerializer, FinanceBlockSerializer, MoneyField,
                                        PeriodSerializer, ReasonCountSerializer, StaffRowSerializer,
                                        StageCountSerializer)
from apps.dashboard.services import PERIODS

from .models import AdSpend, ExportLog, ReportKind


# ---------- so'rov parametrlari ----------

class ReportQuerySerializer(DashboardQuerySerializer):
    period = serializers.ChoiceField(choices=PERIODS, default="month")


class MarketingQuerySerializer(ReportQuerySerializer):
    group_by = serializers.ChoiceField(choices=["source", "campaign"], default="source",
                                       help_text="source — manba bo'yicha; campaign — manba + kampaniya")


class PortraitQuerySerializer(ReportQuerySerializer):
    basis = serializers.ChoiceField(choices=["leads", "buyers"], default="leads",
                                    help_text="leads — davrda kelgan lidlar; buyers — davrda sotib olganlar")


class ExportQuerySerializer(MarketingQuerySerializer, PortraitQuerySerializer):
    report = serializers.ChoiceField(choices=ReportKind.choices)
    file_format = serializers.ChoiceField(choices=["xlsx", "pdf"], default="xlsx")


# ---------- reklama xarajati va eksport jurnali ----------

class AdSpendSerializer(serializers.ModelSerializer):
    source_name = serializers.CharField(source="source.name", read_only=True)

    class Meta:
        model = AdSpend
        fields = ["id", "month", "source", "source_name", "campaign", "amount", "currency", "note", "updated_at"]
        read_only_fields = ["updated_at"]
        validators = []  # takrorni o'zimiz aniq xabar bilan tekshiramiz

    def validate_month(self, value):
        return value.replace(day=1)

    def validate_source(self, value):
        if value.kind != ReferenceKind.SOURCE:
            raise serializers.ValidationError("Manba ro'yxatidan tanlang.")
        return value

    def validate_amount(self, value):
        if value < 0:
            raise serializers.ValidationError("Summa manfiy bo'lmasin.")
        return value

    def validate_campaign(self, value):
        return value.strip()

    def validate(self, attrs):
        def pick(name, default=None):
            return attrs.get(name, getattr(self.instance, name, default))

        dup = AdSpend.objects.filter(month=pick("month"), source=pick("source"), campaign=pick("campaign", ""),
                                     currency=pick("currency", "UZS"))
        if self.instance is not None:
            dup = dup.exclude(pk=self.instance.pk)
        if dup.exists():
            raise serializers.ValidationError({"month": "Bu oy, manba va kampaniya uchun xarajat allaqachon bor — "
                                                        "uni tahrirlang."})
        return attrs


class ExportLogSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = ExportLog
        fields = ["id", "user", "user_name", "report", "file_format", "params", "ip", "created_at"]

    def get_user_name(self, obj) -> str:
        return str(obj.user) if obj.user_id else ""


# ---------- javob sxemasi (frontend tiplari uchun) ----------

class MarketingNumbersSerializer(serializers.Serializer):
    leads = serializers.IntegerField()
    qualified = serializers.IntegerField()
    unqualified = serializers.IntegerField()
    meetings = serializers.IntegerField(help_text="Uchrashuvga kelgan lidlar")
    sales = serializers.IntegerField()
    conversion = serializers.FloatField(allow_null=True, help_text="sotuv / lid, %")
    revenue = MoneyField()
    spend = MoneyField()
    cost_per_lead = MoneyField()
    cost_per_qualified = MoneyField()
    cost_per_meeting = MoneyField()
    cost_per_sale = MoneyField()


class MarketingRowSerializer(MarketingNumbersSerializer):
    source_id = serializers.IntegerField(allow_null=True, help_text="null — manba ko'rsatilmagan")
    source = serializers.CharField()
    campaign = serializers.CharField(allow_null=True, help_text="Faqat group_by=campaign bo'lganda")


class MarketingReportSerializer(serializers.Serializer):
    period = PeriodSerializer()
    group_by = serializers.CharField()
    spend_included = serializers.BooleanField(help_text="Xodim tanlansa xarajat ko'rsatilmaydi")
    rows = MarketingRowSerializer(many=True)
    total = MarketingNumbersSerializer()


class LabelCountSerializer(serializers.Serializer):
    label = serializers.CharField()
    count = serializers.IntegerField()


class NumberStatsSerializer(serializers.Serializer):
    min = serializers.CharField()
    max = serializers.CharField()
    avg = serializers.CharField()
    median = serializers.CharField()


class PortraitFieldSerializer(serializers.Serializer):
    field = serializers.IntegerField()
    code = serializers.CharField()
    name = serializers.CharField()
    field_type = serializers.CharField()
    filled = serializers.IntegerField()
    empty = serializers.IntegerField()
    values = LabelCountSerializer(many=True, help_text="Ro'yxat va belgi maydonlari uchun")
    stats = NumberStatsSerializer(allow_null=True, help_text="Son maydonlari uchun")


class PortraitApartmentsSerializer(serializers.Serializer):
    sales = serializers.IntegerField()
    by_rooms = LabelCountSerializer(many=True)
    avg_area = serializers.CharField(allow_null=True)
    avg_price = MoneyField()


class PortraitReportSerializer(serializers.Serializer):
    period = PeriodSerializer()
    basis = serializers.CharField()
    count = serializers.IntegerField()
    by_source = LabelCountSerializer(many=True)
    fields = PortraitFieldSerializer(many=True)
    apartments = PortraitApartmentsSerializer(allow_null=True, help_text="Faqat basis=buyers")


class UserCountSerializer(serializers.Serializer):
    user = serializers.IntegerField(allow_null=True)
    name = serializers.CharField()
    count = serializers.IntegerField()


class SourceLabelCountSerializer(serializers.Serializer):
    source_id = serializers.IntegerField(allow_null=True)
    source = serializers.CharField()
    count = serializers.IntegerField()


class LossMatrixSerializer(serializers.Serializer):
    stage = serializers.CharField()
    reason = serializers.CharField()
    count = serializers.IntegerField()


class LossesReportSerializer(serializers.Serializer):
    period = PeriodSerializer()
    total = serializers.IntegerField()
    by_reason = ReasonCountSerializer(many=True)
    by_stage = StageCountSerializer(many=True)
    by_user = UserCountSerializer(many=True)
    by_source = SourceLabelCountSerializer(many=True)
    matrix = LossMatrixSerializer(many=True)


class MonthAmountSerializer(serializers.Serializer):
    month = serializers.DateField()
    currency = serializers.CharField()
    amount = serializers.CharField()


class MethodAmountSerializer(serializers.Serializer):
    method = serializers.CharField()
    currency = serializers.CharField()
    amount = serializers.CharField()


class AgingSerializer(serializers.Serializer):
    def get_fields(self):  # kalitlar "1-30" kabi — Python nomi bo'la olmaydi
        return {k: MoneyField() for k in ("1-30", "31-60", "60+")}


class DebtorSerializer(serializers.Serializer):
    contract = serializers.IntegerField()
    number = serializers.CharField()
    client = serializers.CharField()
    lead = serializers.IntegerField()
    office_manager = serializers.CharField()
    currency = serializers.CharField()
    overdue_amount = serializers.CharField()
    overdue_items = serializers.IntegerField()
    oldest_due = serializers.DateField()
    days_overdue = serializers.IntegerField()


class FinanceReportSerializer(serializers.Serializer):
    period = PeriodSerializer()
    summary = FinanceBlockSerializer(help_text="Dashboard'dagi moliya bloki bilan bir xil")
    received_by_month = MonthAmountSerializer(many=True)
    received_by_method = MethodAmountSerializer(many=True)
    aging = AgingSerializer(help_text="Muddati o'tgan qarz, kechikkan kun bo'yicha")
    debtors = DebtorSerializer(many=True)


class KpiRowSerializer(StaffRowSerializer):
    plan_meetings = serializers.IntegerField(allow_null=True)
    plan_revenue = serializers.CharField(allow_null=True)
    plan_currency = serializers.CharField(allow_null=True)
    meetings_pct = serializers.FloatField(allow_null=True)
    revenue_pct = serializers.FloatField(allow_null=True)


class ForecastStageSerializer(serializers.Serializer):
    stage = serializers.IntegerField()
    name = serializers.CharField()
    color = serializers.CharField()
    leads = serializers.IntegerField()
    leads_with_amount = serializers.IntegerField()
    amount = MoneyField()
    sample = serializers.IntegerField(help_text="Tarixda shu etapga yetib yopilgan lidlar")
    won = serializers.IntegerField()
    probability = serializers.FloatField(allow_null=True)
    expected = MoneyField()


class ForecastPipelineSerializer(serializers.Serializer):
    pipeline = serializers.IntegerField()
    name = serializers.CharField()
    is_active = serializers.BooleanField()
    leads = serializers.IntegerField()
    leads_with_amount = serializers.IntegerField()
    amount = MoneyField()
    expected = MoneyField()


class ForecastReportSerializer(serializers.Serializer):
    pipeline = serializers.IntegerField(allow_null=True, help_text="null — hamma voronka (`pipelines` ga qarang)")
    history_days = serializers.IntegerField()
    closed_sample = serializers.IntegerField()
    stages = ForecastStageSerializer(many=True)
    pipelines = ForecastPipelineSerializer(many=True, help_text="Voronka tanlanmaganda, ular bir nechta bo'lsa")
    total_amount = MoneyField()
    total_expected = MoneyField()
