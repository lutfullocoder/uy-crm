"""Mijozlar va lidlar. TZ 3, 3.5."""
from django.conf import settings
from django.contrib.postgres.indexes import GinIndex
from django.db import models

from apps.common.models import TimeStampedModel
from apps.configurator.models import Pipeline, ReferenceItem, Stage, Tag


class Contact(TimeStampedModel):
    full_name = models.CharField("ism", max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="kim yaratdi", null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name="+")

    class Meta:
        verbose_name = "mijoz"
        verbose_name_plural = "mijozlar"
        indexes = [GinIndex(name="contact_name_trgm", fields=["full_name"], opclasses=["gin_trgm_ops"])]

    def __str__(self):
        return self.full_name or f"Mijoz #{self.pk}"


class ContactPhone(models.Model):
    """Telefon `+998901234567` ko'rinishida saqlanadi (tanilmagan format — kiritilgandek, `clean_phone`)
    va butun tizimda yagona — takror lidni shu ushlaydi."""

    contact = models.ForeignKey(Contact, verbose_name="mijoz", related_name="phones", on_delete=models.CASCADE)
    phone = models.CharField("telefon", max_length=64, unique=True)
    is_primary = models.BooleanField("asosiy", default=False)

    class Meta:
        verbose_name = "telefon"
        verbose_name_plural = "telefonlar"
        indexes = [GinIndex(name="phone_trgm", fields=["phone"], opclasses=["gin_trgm_ops"])]

    def __str__(self):
        return self.phone


class Quality(models.TextChoices):
    QUALIFIED = "qualified", "Sifatli"
    UNQUALIFIED = "unqualified", "Sifatsiz"


class Currency(models.TextChoices):
    UZS = "UZS", "So'm"
    USD = "USD", "Dollar"


class Lead(TimeStampedModel):
    contact = models.ForeignKey(Contact, verbose_name="mijoz", related_name="leads", on_delete=models.PROTECT)
    pipeline = models.ForeignKey(Pipeline, verbose_name="voronka", on_delete=models.PROTECT, related_name="leads")
    stage = models.ForeignKey(Stage, verbose_name="etap", on_delete=models.PROTECT, related_name="leads")
    responsible = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="mas'ul operator", null=True, blank=True,
                                    on_delete=models.PROTECT, related_name="leads")
    office_manager = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="ofis menejeri", null=True,
                                       blank=True, on_delete=models.PROTECT, related_name="office_leads")
    source = models.ForeignKey(ReferenceItem, verbose_name="manba", null=True, blank=True,
                               on_delete=models.PROTECT, related_name="+")
    campaign = models.CharField("reklama / kampaniya", max_length=200, blank=True)
    utm = models.JSONField("UTM", default=dict, blank=True)

    amount = models.DecimalField("bitim summasi", max_digits=18, decimal_places=2, null=True, blank=True)
    currency = models.CharField("valyuta", max_length=3, choices=Currency.choices, default=Currency.USD)

    quality = models.CharField("sifat", max_length=12, choices=Quality.choices, blank=True)
    loss_reason = models.ForeignKey(ReferenceItem, verbose_name="yo'qotish sababi", null=True, blank=True,
                                    on_delete=models.PROTECT, related_name="+")
    loss_comment = models.TextField("yo'qotish izohi", blank=True)

    custom_data = models.JSONField("qo'shimcha maydonlar", default=dict, blank=True)
    tags = models.ManyToManyField(Tag, verbose_name="teglar", blank=True, related_name="leads")

    stage_changed_at = models.DateTimeField("etapga o'tgan vaqt", auto_now_add=True)
    last_activity_at = models.DateTimeField("oxirgi harakat", null=True, blank=True,
                                            help_text="Qo'ng'iroq, izoh, vazifa — activity moduli yangilaydi")
    returned_at = models.DateTimeField("qayta tushgan vaqt", null=True, blank=True)
    repeat_count = models.PositiveIntegerField("necha marta qayta tushgan", default=0)
    closed_at = models.DateTimeField("yopilgan vaqt", null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="kim yaratdi", null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name="+")

    class Meta:
        verbose_name = "lid"
        verbose_name_plural = "lidlar"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["pipeline", "stage"]),
            models.Index(fields=["responsible", "stage"]),
            models.Index(fields=["office_manager", "stage"]),
            models.Index(fields=["created_at"]),
            models.Index(fields=["last_activity_at"]),
            GinIndex(name="lead_custom_data_gin", fields=["custom_data"]),
        ]

    def __str__(self):
        return f"Lid #{self.pk}"

    @property
    def is_closed(self) -> bool:
        return self.closed_at is not None


class StageHistory(models.Model):
    """Har bir etap o'zgarishi: qayerdan, qayerga, kim, oldingi etapda qancha turdi (TZ 3.5)."""

    lead = models.ForeignKey(Lead, related_name="stage_history", on_delete=models.CASCADE)
    from_stage = models.ForeignKey(Stage, null=True, blank=True, on_delete=models.PROTECT, related_name="+")
    to_stage = models.ForeignKey(Stage, on_delete=models.PROTECT, related_name="+")
    changed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="+")
    changed_at = models.DateTimeField(auto_now_add=True)
    seconds_in_previous = models.PositiveBigIntegerField("oldingi etapda (soniya)", null=True, blank=True)
    note = models.CharField(max_length=200, blank=True)

    class Meta:
        verbose_name = "etap tarixi"
        verbose_name_plural = "etap tarixi"
        ordering = ["changed_at", "id"]
        indexes = [models.Index(fields=["lead", "changed_at"])]


class EventKind(models.TextChoices):
    LEAD_CREATED = "lead_created", "Lid yaratildi"
    LEAD_RETURNED = "lead_returned", "Raqam qayta tushdi"
    STAGE_CHANGED = "stage_changed", "Etap o'zgardi"
    RESPONSIBLE_CHANGED = "responsible_changed", "Mas'ul almashdi"
    OFFICE_MANAGER_CHANGED = "office_manager_changed", "Ofis menejeri belgilandi"
    FIELD_CHANGED = "field_changed", "Maydon o'zgardi"
    TAG_ADDED = "tag_added", "Teg qo'shildi"
    TAG_REMOVED = "tag_removed", "Teg olib tashlandi"
    TASK_CREATED = "task_created", "Vazifa qo'yildi"
    TASK_COMPLETED = "task_completed", "Vazifa bajarildi"
    NOTE_ADDED = "note_added", "Izoh yozildi"
    MEETING_SCHEDULED = "meeting_scheduled", "Uchrashuv belgilandi"
    MEETING_RESCHEDULED = "meeting_rescheduled", "Uchrashuv vaqti ko'chirildi"
    MEETING_ARRIVED = "meeting_arrived", "Mijoz keldi"
    MEETING_NO_SHOW = "meeting_no_show", "Mijoz kelmadi"
    MEETING_CANCELLED = "meeting_cancelled", "Uchrashuv bekor qilindi"
    BOOKING_CREATED = "booking_created", "Bron qilindi"
    BOOKING_EXTENDED = "booking_extended", "Bron uzaytirildi"
    BOOKING_EXPIRED = "booking_expired", "Bron muddati tugadi"
    BOOKING_CANCELLED = "booking_cancelled", "Bron bekor qilindi"
    SALE_CREATED = "sale_created", "Sotildi"
    SALE_CANCELLED = "sale_cancelled", "Sotuv bekor qilindi"
    CANCEL_REQUESTED = "cancel_requested", "Bekor qilish so'raldi"
    CANCEL_REJECTED = "cancel_rejected", "Bekor qilish rad etildi"
    FORM_SUBMITTED = "form_submitted", "Forma to'ldirildi"
    LEAD_MERGED = "lead_merged", "Lid birlashtirildi"
    CONTRACT_CREATED = "contract_created", "Shartnoma tuzildi"
    CONTRACT_SIGNED = "contract_signed", "Shartnoma imzolandi"
    CONTRACT_COMPLETED = "contract_completed", "Shartnoma yakunlandi"
    CONTRACT_CANCELLED = "contract_cancelled", "Shartnoma bekor qilindi"
    PAYMENT_ADDED = "payment_added", "To'lov kiritildi"
    PAYMENT_APPROVED = "payment_approved", "To'lov tasdiqlandi"
    PAYMENT_REJECTED = "payment_rejected", "To'lov rad etildi"
    CALL = "call", "Qo'ng'iroq"
    MESSAGE = "message", "Xabar"


class LeadEvent(models.Model):
    """Voqealar lentasi (TZ 4): har birida kim va qachon. O'zgarmaydi va o'chirilmaydi.
    `data` — o'zgarish tafsiloti, masalan {"field": "budget", "old": 1, "new": 2}."""

    lead = models.ForeignKey(Lead, related_name="events", on_delete=models.CASCADE)
    kind = models.CharField(max_length=30, choices=EventKind.choices)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                              related_name="+")
    data = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = "voqea"
        verbose_name_plural = "voqealar"
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["lead", "created_at"]), models.Index(fields=["kind", "created_at"])]
