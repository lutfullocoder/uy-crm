"""Vazifalar va izohlar (TZ 4)."""
from django.conf import settings
from django.db import models

from apps.common.models import TimeStampedModel


class Task(TimeStampedModel):
    lead = models.ForeignKey("crm.Lead", verbose_name="lid", related_name="tasks", on_delete=models.CASCADE)
    task_type = models.ForeignKey("configurator.TaskType", verbose_name="turi", null=True, blank=True,
                                  on_delete=models.PROTECT, related_name="+")
    text = models.TextField("matn", blank=True)
    due_at = models.DateTimeField("muddat")
    responsible = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="mas'ul", on_delete=models.PROTECT,
                                    related_name="tasks")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="kim qo'ydi", null=True,
                                   on_delete=models.SET_NULL, related_name="+")
    completed_at = models.DateTimeField("bajarilgan vaqt", null=True, blank=True)
    completed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                     related_name="+")
    result = models.TextField("natija", blank=True)
    reminded_at = models.DateTimeField(null=True, blank=True, editable=False)
    escalated_at = models.DateTimeField(null=True, blank=True, editable=False)

    class Meta:
        verbose_name = "vazifa"
        verbose_name_plural = "vazifalar"
        ordering = ["due_at", "id"]
        indexes = [
            models.Index(fields=["responsible", "completed_at", "due_at"]),
            models.Index(fields=["lead", "completed_at"]),
        ]

    @property
    def is_done(self) -> bool:
        return self.completed_at is not None

    def __str__(self):
        return f"Vazifa #{self.pk}"


class NoteKind(models.TextChoices):
    TEXT = "text", "Matn"
    FILE = "file", "Fayl"
    IMAGE = "image", "Rasm"
    VOICE = "voice", "Ovozli xabar"


def note_upload_to(instance, filename):
    return f"notes/{instance.lead_id}/{filename}"


class Note(TimeStampedModel):
    """Izoh o'chirilmaydi; tahrir qilinsa eski matn NoteRevision ga yoziladi."""

    lead = models.ForeignKey("crm.Lead", verbose_name="lid", related_name="notes", on_delete=models.CASCADE)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, verbose_name="muallif", null=True,
                               on_delete=models.SET_NULL, related_name="+")
    kind = models.CharField("turi", max_length=10, choices=NoteKind.choices, default=NoteKind.TEXT)
    text = models.TextField("matn", blank=True)
    attachment = models.FileField("fayl", upload_to=note_upload_to, blank=True)
    is_pinned = models.BooleanField("tepaga mahkamlangan", default=False)
    mentions = models.ManyToManyField(settings.AUTH_USER_MODEL, verbose_name="belgilangan xodimlar", blank=True,
                                      related_name="mentioned_in_notes")
    edited_at = models.DateTimeField("tahrirlangan", null=True, blank=True)

    class Meta:
        verbose_name = "izoh"
        verbose_name_plural = "izohlar"
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["lead", "created_at"])]

    def __str__(self):
        return f"Izoh #{self.pk}"


class NoteRevision(models.Model):
    note = models.ForeignKey(Note, related_name="revisions", on_delete=models.CASCADE)
    text = models.TextField()
    edited_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    edited_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["edited_at", "id"]
