"""Oylik reja (TZ 5: 'reja va fakt', KPI). Xodimsiz reja — butun kompaniya rejasi."""
from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel
from apps.crm.models import Currency


class SalesPlan(TimeStampedModel):
    month = models.DateField("oy", help_text="Oyning 1-sanasi")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="xodim", null=True, blank=True,
                             on_delete=models.CASCADE, related_name="plans",
                             help_text="Bo'sh — kompaniya bo'yicha umumiy reja")
    meetings = models.PositiveIntegerField("uchrashuvlar", default=0)
    sales = models.PositiveIntegerField("sotuvlar", default=0)
    revenue = models.DecimalField("sotuv summasi", max_digits=18, decimal_places=2, default=0)
    currency = models.CharField("valyuta", max_length=3, choices=Currency.choices, default=Currency.USD)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="+")

    class Meta:
        verbose_name = "reja"
        verbose_name_plural = "rejalar"
        ordering = ["-month", "user_id"]
        constraints = [
            models.UniqueConstraint(fields=["month", "user"], name="one_plan_per_user_month"),
            models.UniqueConstraint(fields=["month"], condition=Q(user__isnull=True), name="one_company_plan_month"),
            models.CheckConstraint(condition=Q(month__day=1), name="plan_month_first_day"),
        ]

    def __str__(self):
        return f"{self.month:%Y-%m} {self.user or 'kompaniya'}"
