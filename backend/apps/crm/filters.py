from decimal import Decimal, InvalidOperation

import django_filters as df
from django.db.models import Q
from rest_framework.exceptions import ValidationError

from apps.configurator.models import CustomField, FieldType, StageKind

from .models import Lead, Quality
from .services import LeadState


class NumberInFilter(df.BaseInFilter, df.NumberFilter):
    pass


class LeadFilter(df.FilterSet):
    """TZ 3.5 filtrlar. Qo'shimcha maydonlar: ?cf_<kod>=qiymat, sonlar uchun ?cf_<kod>_min= / _max=."""

    q = df.CharFilter(method="filter_q", label="Ism yoki telefon")
    pipeline = df.NumberFilter()
    stage = NumberInFilter(field_name="stage", lookup_expr="in")
    source = NumberInFilter(field_name="source", lookup_expr="in")
    responsible = df.CharFilter(method="filter_user", label="Operator id yoki 'none'")
    office_manager = df.CharFilter(method="filter_user", label="Ofis menejeri id yoki 'none'")
    quality = df.ChoiceFilter(choices=Quality.choices)
    loss_reason = NumberInFilter(field_name="loss_reason", lookup_expr="in")
    tag = NumberInFilter(method="filter_tags", label="Teglar (hammasi bo'lishi kerak)")
    created_from = df.DateFilter(field_name="created_at", lookup_expr="date__gte")
    created_to = df.DateFilter(field_name="created_at", lookup_expr="date__lte")
    state = df.MultipleChoiceFilter(choices=LeadState.CHOICES)
    closed_from = df.DateFilter(field_name="closed_at", lookup_expr="date__gte")
    closed_to = df.DateFilter(field_name="closed_at", lookup_expr="date__lte")
    stage_kind = df.ChoiceFilter(field_name="stage__kind", choices=StageKind.choices, label="Etap turi")
    is_closed = df.BooleanFilter(field_name="closed_at", lookup_expr="isnull", exclude=True)
    task_status = df.ChoiceFilter(method="filter_task_status", label="Vazifa holati", choices=[
        ("none", "Vazifasiz"), ("overdue", "Muddati o'tgan"), ("today", "Bugungi"), ("has", "Vazifasi bor")])

    class Meta:
        model = Lead
        fields = []

    def filter_q(self, qs, name, value):
        value = value.strip()
        digits = "".join(ch for ch in value if ch.isdigit())
        cond = Q(contact__full_name__icontains=value)
        if len(digits) >= 3:
            cond |= Q(contact__phones__phone__contains=digits)
        return qs.filter(cond).distinct()

    def filter_user(self, qs, name, value):
        if value == "none":
            return qs.filter(**{f"{name}__isnull": True})
        if not value.isdigit():
            raise ValidationError({name: "Xodim id yoki 'none' bo'lishi kerak."})
        return qs.filter(**{f"{name}_id": int(value)})

    def filter_task_status(self, qs, name, value):
        from apps.activity.models import Task
        from apps.activity.services import bucket_filter

        if value == "none":
            return qs.filter(has_open_task=False)
        if value == "has":
            return qs.filter(has_open_task=True)
        tasks = bucket_filter(Task.objects.all(), value)
        return qs.filter(id__in=tasks.values("lead_id"))

    def filter_tags(self, qs, name, value):
        for tag_id in value:
            qs = qs.filter(tags__id=tag_id)
        return qs.distinct()

    def filter_queryset(self, queryset):
        queryset = super().filter_queryset(queryset)
        params = {k: v for k, v in self.data.items() if k.startswith("cf_")}
        if not params:
            return queryset
        fields = {f.code: f for f in CustomField.objects.filter(is_active=True)}
        for key, value in params.items():
            code, op = key[3:], "exact"
            for suffix in ("_min", "_max"):
                if code.endswith(suffix) and code[: -len(suffix)] in fields:
                    code, op = code[: -len(suffix)], suffix[1:]
            field = fields.get(code)
            if field is None:
                raise ValidationError({key: "Bunday maydon yo'q."})
            path = f"custom_data__{code}"
            if field.field_type == FieldType.NUMBER:
                try:
                    num = Decimal(value)
                    if not num.is_finite():
                        raise InvalidOperation
                except InvalidOperation:
                    raise ValidationError({key: "Son bo'lishi kerak."}) from None
                num = int(num) if num == num.to_integral_value() else float(num)  # JSONB bilan solishtirish
                lookup = {"exact": "", "min": "__gte", "max": "__lte"}[op]
                queryset = queryset.filter(**{f"{path}{lookup}": num})
            elif field.field_type == FieldType.MULTISELECT:
                queryset = queryset.filter(**{f"{path}__contains": [value]})
            elif field.field_type == FieldType.CHECKBOX:
                queryset = queryset.filter(**{path: value.lower() in ("1", "true")})
            elif field.field_type == FieldType.TEXT:
                queryset = queryset.filter(**{f"{path}__icontains": value})
            else:
                queryset = queryset.filter(**{path: value})
        return queryset
