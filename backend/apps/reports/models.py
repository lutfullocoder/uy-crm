"""Hisobotlar uchun ma'lumot: reklama xarajati (lid narxi hisobi) va eksport jurnali (audit)."""
from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel
from apps.configurator.models import ReferenceItem
from apps.realty.models import MONEY, Currency


class AdSpend(TimeStampedModel):
    """Oylik reklama xarajati: manba (va ixtiyoriy kampaniya) × oy × summa. ROP qo'lda kiritadi.
    Davr oyni qisman qamrasa xarajat kunlar ulushiga bo'linadi (services.spend_in_period)."""

    month = models.DateField("oy", help_text="Oyning 1-sanasi")
    source = models.ForeignKey(ReferenceItem, verbose_name="manba", on_delete=models.PROTECT, related_name="+")
    campaign = models.CharField("kampaniya", max_length=200, blank=True,
                                help_text="Bo'sh — manba bo'yicha umumiy xarajat. "
                                          "Lid kartasidagi kampaniya nomi bilan bir xil")
    amount = models.DecimalField("summa", **MONEY)
    currency = models.CharField("valyuta", max_length=3, choices=Currency.choices, default=Currency.UZS)
    note = models.CharField("izoh", max_length=300, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="+")

    class Meta:
        verbose_name = "reklama xarajati"
        verbose_name_plural = "reklama xarajatlari"
        ordering = ["-month", "source_id", "campaign"]
        constraints = [
            models.UniqueConstraint(fields=["month", "source", "campaign", "currency"], name="uniq_ad_spend"),
            models.CheckConstraint(condition=Q(month__day=1), name="ad_spend_month_first_day"),
            models.CheckConstraint(condition=Q(amount__gte=0), name="ad_spend_amount_non_negative"),
        ]

    def __str__(self):
        return f"{self.month:%Y-%m} {self.source} {self.campaign} {self.amount} {self.currency}"


class ReportKind(models.TextChoices):
    MARKETING = "marketing", "Marketing"
    PORTRAIT = "portrait", "Mijoz portreti"
    LOSSES = "losses", "Yo'qotishlar"
    FINANCE = "finance", "Moliya"
    KPI = "kpi", "KPI"
    FORECAST = "forecast", "Sotuv prognozi"
    LEADS = "leads", "Lidlar ro'yxati"


class ExportLog(models.Model):
    """Kim, qachon, qaysi hisobotni qaysi filtr bilan yuklab oldi. O'zgarmaydi va o'chirilmaydi."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    report = models.CharField("hisobot", max_length=20, choices=ReportKind.choices)
    file_format = models.CharField("format", max_length=10, default="xlsx")
    params = models.JSONField("filtrlar", default=dict, blank=True)
    ip = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = "eksport"
        verbose_name_plural = "eksport jurnali"
        ordering = ["-created_at", "-id"]
