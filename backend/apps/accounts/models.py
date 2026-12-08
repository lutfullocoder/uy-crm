from django.contrib.auth.models import AbstractUser
from django.db import models


class Role(models.TextChoices):
    OPERATOR = "operator", "Operator"
    OFFICE_MANAGER = "office_manager", "Ofis menejeri"
    ROP = "rop", "ROP"


class Team(models.Model):
    name = models.CharField("nomi", max_length=120, unique=True)

    class Meta:
        verbose_name = "jamoa"
        verbose_name_plural = "jamoalar"

    def __str__(self):
        return self.name


class User(AbstractUser):
    role = models.CharField("rol", max_length=20, choices=Role.choices, default=Role.OPERATOR)
    phone = models.CharField("telefon", max_length=20, blank=True)
    team = models.ForeignKey(Team, verbose_name="jamoa", null=True, blank=True, on_delete=models.SET_NULL)
    telegram_chat_id = models.CharField("Telegram chat id", max_length=32, blank=True)
    accepts_leads = models.BooleanField("yangi lid oladi", default=True,
                                        help_text="O'chirilsa navbat bilan taqsimlashda qatnashmaydi (ta'til, kasal)")
    last_lead_assigned_at = models.DateTimeField("oxirgi lid berilgan vaqt", null=True, blank=True, editable=False)
    pbx_extension = models.CharField("ichki raqam (onlinePBX)", max_length=10, blank=True,
                                     help_text="Qo'ng'iroqni xodimga bog'lash va kartadan qo'ng'iroq qilish uchun")

    class Meta:
        verbose_name = "xodim"
        verbose_name_plural = "xodimlar"
        indexes = [models.Index(fields=["role", "is_active"])]
        constraints = [models.UniqueConstraint(fields=["pbx_extension"], condition=~models.Q(pbx_extension=""),
                                               name="unique_pbx_extension")]

    @property
    def is_rop(self) -> bool:
        return self.role == Role.ROP

    def __str__(self):
        return self.get_full_name() or self.username
