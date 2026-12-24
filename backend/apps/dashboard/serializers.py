from rest_framework import serializers

from apps.accounts.models import Role, User
from apps.configurator.models import Pipeline
from apps.realty.models import Project

from .models import SalesPlan
from .services import PERIODS


class DashboardQuerySerializer(serializers.Serializer):
    period = serializers.ChoiceField(choices=PERIODS, default="today")
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), required=False,
                                              help_text="Faqat ROP uchun: shu xodim bo'yicha")
    pipeline = serializers.PrimaryKeyRelatedField(queryset=Pipeline.objects.all(), required=False)
    project = serializers.PrimaryKeyRelatedField(queryset=Project.objects.all(), required=False,
                                                 help_text="Obyekt: bron va sotuvlar shu loyiha bo'yicha")


class SalesPlanSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = SalesPlan
        fields = ["id", "month", "user", "user_name", "meetings", "sales", "revenue", "currency", "updated_at"]
        read_only_fields = ["updated_at"]
        validators = []  # takrorni o'zimiz aniq xabar bilan tekshiramiz

    def get_user_name(self, obj) -> str:
        return str(obj.user) if obj.user_id else "Kompaniya"

    def validate_month(self, value):
        return value.replace(day=1)

    def validate_user(self, value):
        if value is not None and value.role not in (Role.OPERATOR, Role.OFFICE_MANAGER):
            raise serializers.ValidationError("Reja operator yoki ofis menejeriga qo'yiladi.")
        return value

    def validate(self, attrs):
        month = attrs.get("month", getattr(self.instance, "month", None))
        user = attrs.get("user", getattr(self.instance, "user", None))
        dup = SalesPlan.objects.filter(month=month, user=user)
        if self.instance is not None:
            dup = dup.exclude(pk=self.instance.pk)
        if dup.exists():
            raise serializers.ValidationError({"month": "Bu oy uchun reja allaqachon bor — uni tahrirlang."})
        return attrs


# ---------- javob sxemasi (frontend tiplari uchun) ----------

class CountItemSerializer(serializers.Serializer):
    count = serializers.IntegerField()


class SourceCountSerializer(CountItemSerializer):
    source = serializers.CharField()
    source_id = serializers.IntegerField(allow_null=True, help_text="null — manba ko'rsatilmagan")


class ReasonCountSerializer(CountItemSerializer):
    reason_id = serializers.IntegerField(allow_null=True, help_text="null — sabab ko'rsatilmagan")
    reason = serializers.CharField()


class StageCountSerializer(CountItemSerializer):
    stage = serializers.CharField()


MoneyField = lambda **kw: serializers.DictField(child=serializers.CharField(), help_text="valyuta -> summa", **kw)  # noqa: E731


class LeadsBlockSerializer(serializers.Serializer):
    created = serializers.IntegerField()
    returned = serializers.IntegerField()
    new = serializers.IntegerField()
    in_work = serializers.IntegerField()
    stale = serializers.IntegerField()
    waiting_return = serializers.IntegerField()
    by_source = SourceCountSerializer(many=True)
    qualified = serializers.IntegerField()
    unqualified = serializers.IntegerField()


class TasksBlockSerializer(serializers.Serializer):
    overdue = serializers.IntegerField()
    today = serializers.IntegerField()
    completed = serializers.IntegerField()
    leads_without_task = serializers.IntegerField()


class CallsBlockSerializer(serializers.Serializer):
    inbound = serializers.IntegerField()
    outbound = serializers.IntegerField()
    missed = serializers.IntegerField()
    answered = serializers.IntegerField()
    talk_minutes = serializers.IntegerField()
    first_response_seconds = serializers.IntegerField(allow_null=True)


class FunnelStageSerializer(serializers.Serializer):
    stage = serializers.IntegerField()
    name = serializers.CharField()
    kind = serializers.CharField()
    color = serializers.CharField()
    count = serializers.IntegerField()
    amount = MoneyField()
    avg_days = serializers.FloatField(allow_null=True)
    reached = serializers.IntegerField(allow_null=True)
    conversion = serializers.FloatField(allow_null=True)


class FunnelPipelineSerializer(serializers.Serializer):
    pipeline = serializers.IntegerField()
    name = serializers.CharField()
    is_active = serializers.BooleanField()
    open = serializers.IntegerField(help_text="Hozir ochiq lidlar")
    amount = MoneyField()
    cohort = serializers.IntegerField(help_text="Davrda kelgan lidlar")
    won = serializers.IntegerField(help_text="Davrda kelganlardan sotuvga yetgani")
    conversion = serializers.FloatField(allow_null=True)


class FunnelBlockSerializer(serializers.Serializer):
    pipeline = serializers.IntegerField(allow_null=True, help_text="null — hamma voronka (`pipelines` ga qarang)")
    cohort = serializers.IntegerField()
    stages = FunnelStageSerializer(many=True)
    pipelines = FunnelPipelineSerializer(many=True, help_text="Voronka tanlanmaganda, ular bir nechta bo'lsa")


class PlanFactSerializer(serializers.Serializer):
    meetings = serializers.IntegerField()
    sales = serializers.IntegerField()
    revenue = serializers.CharField()
    currency = serializers.CharField()
    meetings_pct = serializers.FloatField(allow_null=True)
    sales_pct = serializers.FloatField(allow_null=True)
    revenue_pct = serializers.FloatField(allow_null=True)


class SalesBlockSerializer(serializers.Serializer):
    meetings_booked = serializers.IntegerField()
    meetings_held = serializers.IntegerField()
    no_show = serializers.IntegerField()
    bookings = serializers.IntegerField()
    sales = serializers.IntegerField()
    sold_area = serializers.CharField()
    revenue = MoneyField()
    plan = PlanFactSerializer(allow_null=True)


class FinanceBlockSerializer(serializers.Serializer):
    contracts_signed = serializers.IntegerField()
    received = MoneyField()
    expected = MoneyField()
    overdue = MoneyField()
    debtors = serializers.IntegerField()
    pending_approval = serializers.IntegerField()


class LossesBlockSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    by_reason = ReasonCountSerializer(many=True)
    by_stage = StageCountSerializer(many=True)


class PeriodSerializer(serializers.Serializer):
    # "from" — Python kalit so'zi, shuning uchun maydon nomi alohida beriladi
    def get_fields(self):
        return {"from": serializers.DateField(), "to": serializers.DateField()}


class DashboardSerializer(serializers.Serializer):
    period = PeriodSerializer()
    user = serializers.IntegerField(allow_null=True)
    leads = LeadsBlockSerializer()
    tasks = TasksBlockSerializer()
    calls = CallsBlockSerializer()
    funnel = FunnelBlockSerializer()
    sales = SalesBlockSerializer()
    finance = FinanceBlockSerializer()
    losses = LossesBlockSerializer()


class StaffRowSerializer(serializers.Serializer):
    user = serializers.IntegerField()
    name = serializers.CharField()
    role = serializers.CharField()
    leads = serializers.IntegerField()
    calls_outbound = serializers.IntegerField()
    calls_answered = serializers.IntegerField()
    talk_minutes = serializers.IntegerField()
    meetings = serializers.IntegerField()
    bookings = serializers.IntegerField()
    sales = serializers.IntegerField()
    revenue = MoneyField()
    conversion = serializers.FloatField(allow_null=True)
    overdue_tasks = serializers.IntegerField()
    plan_sales = serializers.IntegerField(allow_null=True)
    plan_pct = serializers.FloatField(allow_null=True)
