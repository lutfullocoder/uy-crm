"""Qo'ng'iroqlar (TZ 4: IP-telefoniya). onlinePBX webhookidan yoziladi."""
from django.conf import settings
from django.db import models


class CallDirection(models.TextChoices):
    INBOUND = "inbound", "Kiruvchi"
    OUTBOUND = "outbound", "Chiquvchi"


class CallStatus(models.TextChoices):
    RINGING = "ringing", "Jiringlamoqda"
    IN_PROGRESS = "in_progress", "Gaplashmoqda"
    ANSWERED = "answered", "Gaplashildi"
    MISSED = "missed", "Javobsiz"


class Call(models.Model):
    external_id = models.CharField("PBX id (uuid)", max_length=64, unique=True)
    direction = models.CharField("yo'nalish", max_length=10, choices=CallDirection.choices)
    status = models.CharField("holat", max_length=12, choices=CallStatus.choices, default=CallStatus.RINGING)
    phone = models.CharField("mijoz raqami", max_length=20, blank=True, db_index=True)
    extension = models.CharField("ichki raqam", max_length=10, blank=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="xodim", null=True, blank=True,
                             on_delete=models.SET_NULL, related_name="calls")
    lead = models.ForeignKey("crm.Lead", verbose_name="lid", null=True, blank=True, on_delete=models.SET_NULL,
                             related_name="calls")
    started_at = models.DateTimeField("boshlangan vaqt")
    answered_at = models.DateTimeField("javob berilgan vaqt", null=True, blank=True)
    ended_at = models.DateTimeField("tugagan vaqt", null=True, blank=True)
    duration = models.PositiveIntegerField("umumiy davomiylik (soniya)", default=0)
    talk_seconds = models.PositiveIntegerField("gaplashilgan (soniya)", default=0)
    hangup_cause = models.CharField("tugash sababi", max_length=60, blank=True)
    recording_url = models.URLField("yozuv havolasi", max_length=1000, blank=True)
    raw = models.JSONField("PBX ma'lumoti", default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "qo'ng'iroq"
        verbose_name_plural = "qo'ng'iroqlar"
        ordering = ["-started_at", "-id"]
        indexes = [
            models.Index(fields=["lead", "started_at"]),
            models.Index(fields=["user", "started_at"]),
            models.Index(fields=["started_at", "direction", "status"]),
        ]

    def __str__(self):
        return f"{self.get_direction_display()} {self.phone} ({self.get_status_display()})"
