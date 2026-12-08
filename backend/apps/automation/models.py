"""Bildirishnomalar (TZ 3.6 'Eslatma: tizim ichida va Telegram bot orqali')."""
from django.conf import settings
from django.db import models


class NotificationKind(models.TextChoices):
    NEW_LEAD = "new_lead", "Yangi lid"
    LEAD_RETURNED = "lead_returned", "Mijoz qayta murojaat qildi"
    TASK_REMINDER = "task_reminder", "Vazifa eslatmasi"
    TASK_OVERDUE = "task_overdue", "Vazifa kechikdi"
    MEETING_SCHEDULED = "meeting_scheduled", "Yangi uchrashuv"
    MEETING_REMINDER = "meeting_reminder", "Uchrashuv eslatmasi"
    BOOKING_EXPIRED = "booking_expired", "Bron muddati tugadi"
    CANCEL_REQUESTED = "cancel_requested", "Bekor qilish so'rovi"
    UNASSIGNED_LEADS = "unassigned_leads", "Taqsimlanmagan lidlar"
    STALE_LEADS = "stale_leads", "Harakatsiz lidlar"
    INCOMING_CALL = "incoming_call", "Kiruvchi qo'ng'iroq"
    MISSED_CALL = "missed_call", "Javobsiz qo'ng'iroq"
    DAILY_REPORT = "daily_report", "Kunlik hisobot"
    PAYMENT_PENDING = "payment_pending", "To'lov tasdiqni kutmoqda"
    PAYMENT_REVIEWED = "payment_reviewed", "To'lov ko'rib chiqildi"
    PAYMENT_DUE = "payment_due", "To'lov muddati yaqin"
    PAYMENT_OVERDUE = "payment_overdue", "To'lov kechikdi"


class Notification(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="notifications", on_delete=models.CASCADE)
    kind = models.CharField(max_length=30, choices=NotificationKind.choices)
    title = models.CharField(max_length=200)
    text = models.TextField(blank=True)
    lead = models.ForeignKey("crm.Lead", null=True, blank=True, related_name="+", on_delete=models.CASCADE)
    key = models.CharField(max_length=100, blank=True, help_text="Takrorlanmaslik uchun (masalan task:15)")
    read_at = models.DateTimeField(null=True, blank=True)
    telegram_sent_at = models.DateTimeField(null=True, blank=True)
    telegram_error = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = "bildirishnoma"
        verbose_name_plural = "bildirishnomalar"
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["user", "read_at", "-created_at"]),
                   models.Index(fields=["user", "kind", "key"])]

    def __str__(self):
        return self.title
