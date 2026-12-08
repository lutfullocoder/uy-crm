"""Shartnoma va to'lovlar (TZ 6).

Valyuta qarori: shartnoma qaysi valyutada bo'lsa, grafik, to'lovlar va qarzdorlik ham shu valyutada.
Kurs bo'yicha qayta hisoblash yo'q; to'lov kunidagi kurs faqat ma'lumot uchun yoziladi.
"""
from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel
from apps.realty.models import MONEY, Currency


class ContractStatus(models.TextChoices):
    DRAFT = "draft", "Loyiha"
    SIGNED = "signed", "Imzolandi"
    CANCELLED = "cancelled", "Bekor qilindi"
    COMPLETED = "completed", "Yakunlandi"


def template_upload_to(instance, filename):
    return f"contract_templates/{filename}"


def document_upload_to(instance, filename):
    return f"contracts/{instance.pk}/{filename}"


def receipt_upload_to(instance, filename):
    return f"payments/{instance.contract_id}/{filename}"


class ContractTemplate(TimeStampedModel):
    """Word (.docx) shablon. Matnda {{client_name}} kabi belgilar — ro'yxati API'da (placeholders)."""

    name = models.CharField("nomi", max_length=160)
    file = models.FileField("fayl (.docx)", upload_to=template_upload_to)
    project = models.ForeignKey("realty.Project", verbose_name="loyiha", null=True, blank=True,
                                on_delete=models.SET_NULL, related_name="+",
                                help_text="Bo'sh — hamma loyihalar uchun")
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = "shartnoma shabloni"
        verbose_name_plural = "shartnoma shablonlari"
        ordering = ["name", "id"]

    def __str__(self):
        return self.name


class ContractSequence(models.Model):
    """Shartnoma raqami yil bo'yicha ketma-ket: 2026-0001. Qator qulflanadi — raqam takrorlanmaydi."""

    year = models.PositiveSmallIntegerField(primary_key=True)
    last = models.PositiveIntegerField(default=0)


class Contract(TimeStampedModel):
    number = models.CharField("raqam", max_length=30, unique=True)
    sale = models.OneToOneField("realty.Sale", verbose_name="sotuv", on_delete=models.PROTECT,
                                related_name="contract")
    lead = models.ForeignKey("crm.Lead", verbose_name="lid", on_delete=models.PROTECT, related_name="contracts")
    status = models.CharField("holat", max_length=10, choices=ContractStatus.choices, default=ContractStatus.DRAFT)
    contract_date = models.DateField("shartnoma sanasi")
    price = models.DecimalField("shartnoma summasi", **MONEY)
    currency = models.CharField("valyuta", max_length=3, choices=Currency.choices)
    down_payment = models.DecimalField("boshlang'ich to'lov", **MONEY)
    months = models.PositiveSmallIntegerField("oylar soni", default=0)
    first_due_date = models.DateField("birinchi oylik to'lov sanasi", null=True, blank=True)

    client_name = models.CharField("mijoz F.I.Sh.", max_length=200)
    client_passport = models.CharField("pasport seriya va raqami", max_length=30, blank=True)
    client_passport_issued = models.CharField("pasport kim tomonidan, qachon berilgan", max_length=200, blank=True)
    client_birth_date = models.DateField("tug'ilgan sana", null=True, blank=True)
    client_address = models.CharField("yashash manzili", max_length=300, blank=True)

    template = models.ForeignKey(ContractTemplate, verbose_name="shablon", null=True, blank=True,
                                 on_delete=models.SET_NULL, related_name="+")
    document = models.FileField("shartnoma fayli", upload_to=document_upload_to, blank=True)
    document_generated_at = models.DateTimeField(null=True, blank=True)

    signed_at = models.DateTimeField(null=True, blank=True)
    signed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                  related_name="+")
    completed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancel_reason = models.CharField("bekor qilish sababi", max_length=300, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    note = models.TextField("izoh", blank=True)

    class Meta:
        verbose_name = "shartnoma"
        verbose_name_plural = "shartnomalar"
        ordering = ["-contract_date", "-id"]
        constraints = [
            models.CheckConstraint(condition=Q(price__gt=0), name="contract_price_positive"),
            models.CheckConstraint(condition=Q(down_payment__gte=0) & Q(down_payment__lte=models.F("price")),
                                   name="contract_down_payment_range"),
        ]
        indexes = [models.Index(fields=["status", "contract_date"]), models.Index(fields=["lead", "status"])]

    def __str__(self):
        return f"Shartnoma {self.number}"


class ScheduleItem(models.Model):
    """To'lov grafigi qatori. paid_amount — tasdiqlangan to'lovlar muddat tartibida taqsimlanganda
    shu qatorga tushgan qism (recalc_schedule hisoblaydi)."""

    contract = models.ForeignKey(Contract, related_name="schedule", on_delete=models.CASCADE)
    number = models.PositiveSmallIntegerField("tartib", help_text="0 — boshlang'ich to'lov")
    due_date = models.DateField("to'lov sanasi")
    amount = models.DecimalField("summa", **MONEY)
    paid_amount = models.DecimalField("to'langan", default=0, **MONEY)
    reminded_at = models.DateTimeField(null=True, blank=True, editable=False)
    overdue_task_at = models.DateTimeField(null=True, blank=True, editable=False)

    class Meta:
        verbose_name = "grafik qatori"
        verbose_name_plural = "to'lov grafigi"
        ordering = ["contract", "due_date", "number"]
        constraints = [
            models.UniqueConstraint(fields=["contract", "number"], name="uniq_schedule_number"),
            models.CheckConstraint(condition=Q(amount__gt=0), name="schedule_amount_positive"),
        ]
        indexes = [models.Index(fields=["due_date"])]

    @property
    def remaining(self):
        return self.amount - self.paid_amount


class PaymentMethod(models.TextChoices):
    CASH = "cash", "Naqd"
    CARD = "card", "Karta"
    TRANSFER = "transfer", "Bank o'tkazmasi"
    PAYME = "payme", "Payme"
    CLICK = "click", "Click"


class PaymentStatus(models.TextChoices):
    PENDING = "pending", "Tasdiq kutilmoqda"
    APPROVED = "approved", "Tasdiqlandi"
    REJECTED = "rejected", "Rad etildi"


class Payment(TimeStampedModel):
    """Kiritilgan to'lov: ofis menejeri kiritadi (chek bilan), ROP tasdiqlaydi. ROP kiritsa darhol tasdiqlanadi."""

    contract = models.ForeignKey(Contract, verbose_name="shartnoma", related_name="payments",
                                 on_delete=models.PROTECT)
    amount = models.DecimalField("summa", **MONEY)
    currency = models.CharField("valyuta", max_length=3, choices=Currency.choices)
    paid_at = models.DateField("to'langan sana")
    method = models.CharField("usul", max_length=10, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    exchange_rate = models.DecimalField("kurs (1 USD = so'm)", max_digits=12, decimal_places=2, null=True,
                                        blank=True, help_text="Faqat ma'lumot uchun, hisobga ta'sir qilmaydi")
    receipt = models.FileField("chek", upload_to=receipt_upload_to, blank=True)
    note = models.CharField("izoh", max_length=300, blank=True)
    status = models.CharField("holat", max_length=10, choices=PaymentStatus.choices, default=PaymentStatus.PENDING)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                    related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reject_reason = models.CharField("rad etish sababi", max_length=300, blank=True)

    class Meta:
        verbose_name = "to'lov"
        verbose_name_plural = "to'lovlar"
        ordering = ["-paid_at", "-id"]
        constraints = [models.CheckConstraint(condition=Q(amount__gt=0), name="payment_amount_positive")]
        indexes = [models.Index(fields=["contract", "status"]), models.Index(fields=["status", "paid_at"])]

    def __str__(self):
        return f"To'lov #{self.pk} {self.amount} {self.currency}"
