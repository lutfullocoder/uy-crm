"""Ofis menejerlari uchrashuvlari (TZ 3.3, 3.5)."""
from django.conf import settings
from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.fields import RangeOperators
from django.db import models
from django.db.models import Func, Q

from apps.common.models import TimeStampedModel


class WorkSchedule(models.Model):
    """ROP kiritadi: ofis menejeri qaysi kun, soat nechadan nechagacha, uchrashuv necha daqiqa."""

    office_manager = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="ofis menejeri",
                                       related_name="work_schedules", on_delete=models.CASCADE)
    weekday = models.PositiveSmallIntegerField("hafta kuni", choices=[
        (0, "Dushanba"), (1, "Seshanba"), (2, "Chorshanba"), (3, "Payshanba"), (4, "Juma"), (5, "Shanba"),
        (6, "Yakshanba")])
    start_time = models.TimeField("boshlanishi")
    end_time = models.TimeField("tugashi")
    slot_minutes = models.PositiveSmallIntegerField("uchrashuv davomiyligi (daqiqa)", default=60)

    class Meta:
        verbose_name = "ish jadvali"
        verbose_name_plural = "ish jadvallari"
        ordering = ["office_manager", "weekday", "start_time"]
        constraints = [
            models.CheckConstraint(condition=Q(end_time__gt=models.F("start_time")), name="schedule_end_after_start"),
            models.CheckConstraint(condition=Q(slot_minutes__gte=10) & Q(slot_minutes__lte=480),
                                   name="schedule_slot_range"),
        ]


class DayOff(models.Model):
    """Dam olish / kasallik kuni — shu kunga uchrashuv yozilmaydi."""

    office_manager = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="days_off", on_delete=models.CASCADE)
    date = models.DateField("sana")
    reason = models.CharField("sabab", max_length=200, blank=True)

    class Meta:
        verbose_name = "dam olish kuni"
        verbose_name_plural = "dam olish kunlari"
        constraints = [models.UniqueConstraint(fields=["office_manager", "date"], name="uniq_day_off")]


class MeetingStatus(models.TextChoices):
    SCHEDULED = "scheduled", "Belgilangan"
    ARRIVED = "arrived", "Keldi"
    NO_SHOW = "no_show", "Kelmadi"
    CANCELLED = "cancelled", "Bekor qilindi"


ACTIVE_STATUSES = [MeetingStatus.SCHEDULED, MeetingStatus.ARRIVED]


class TsTzRange(Func):
    function = "TSTZRANGE"
    output_field = models.DateTimeField()  # faqat constraint ifodasi uchun


class Meeting(TimeStampedModel):
    lead = models.ForeignKey("crm.Lead", verbose_name="lid", related_name="meetings", on_delete=models.CASCADE)
    office_manager = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="ofis menejeri",
                                       related_name="meetings", on_delete=models.PROTECT)
    starts_at = models.DateTimeField("boshlanishi")
    ends_at = models.DateTimeField("tugashi")
    status = models.CharField("holat", max_length=12, choices=MeetingStatus.choices,
                              default=MeetingStatus.SCHEDULED)
    summary = models.CharField("qisqa talab", max_length=300, blank=True,
                               help_text="Masalan: 2 xona, 60 m², 50 000$ gacha")
    booked_by = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="kim yozdi", null=True,
                                  on_delete=models.SET_NULL, related_name="+")
    status_changed_at = models.DateTimeField(null=True, blank=True)
    status_changed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                          on_delete=models.SET_NULL, related_name="+")
    cancel_reason = models.CharField("bekor qilish sababi", max_length=300, blank=True)
    reschedule_count = models.PositiveSmallIntegerField(default=0)
    reminded_at = models.DateTimeField(null=True, blank=True, editable=False)

    class Meta:
        verbose_name = "uchrashuv"
        verbose_name_plural = "uchrashuvlar"
        ordering = ["starts_at", "id"]
        indexes = [models.Index(fields=["office_manager", "starts_at"]), models.Index(fields=["lead", "status"])]
        constraints = [
            models.CheckConstraint(condition=Q(ends_at__gt=models.F("starts_at")), name="meeting_end_after_start"),
            # Baza darajasidagi qulf: bitta ofis menejerida faol uchrashuvlar vaqti ustma-ust tushmaydi.
            ExclusionConstraint(
                name="meeting_no_overlap",
                expressions=[(TsTzRange("starts_at", "ends_at"), RangeOperators.OVERLAPS),
                             ("office_manager", RangeOperators.EQUAL)],
                condition=Q(status__in=ACTIVE_STATUSES),
            ),
        ]

    def __str__(self):
        return f"Uchrashuv #{self.pk}"
