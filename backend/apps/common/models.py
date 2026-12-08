from django.db import models


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField("yaratilgan", auto_now_add=True)
    updated_at = models.DateTimeField("o'zgartirilgan", auto_now=True)

    class Meta:
        abstract = True


class OrderedActiveModel(TimeStampedModel):
    """Sozlamalardagi ro'yxatlar uchun: tartib va soft delete."""

    order = models.PositiveIntegerField("tartib", default=0)
    is_active = models.BooleanField("faol", default=True)

    class Meta:
        abstract = True
        ordering = ["order", "id"]
