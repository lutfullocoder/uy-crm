"""Tashqi manbalar (TZ 7): sayt formasi, Meta lid formalari."""
import secrets

from django.db import models


def new_token() -> str:
    return secrets.token_urlsafe(24)


class FormChannel(models.TextChoices):
    SITE = "site", "Sayt formasi"
    SHEETS = "sheets", "Google Sheets"


class LeadForm(models.Model):
    """Lid kiradigan forma: sayt yoki Google Sheets (Apps Script qatorlarni yuboradi). Har formaga alohida maxfiy
    token — URL'da yuradi, ROP istalgan vaqt almashtiradi."""

    name = models.CharField("nomi", max_length=120)
    channel = models.CharField("kanal", max_length=10, choices=FormChannel.choices, default=FormChannel.SITE)
    field_map = models.JSONField(
        "ustunlar", default=dict, blank=True,
        help_text="Jadval ustuni → maydon: phone, name, comment, telegram, utm_*, cf:<kod>. "
                  "Moslanmagan ustun lid lentasida «qo'shimcha» bo'lib ko'rinadi")
    token = models.CharField(max_length=64, unique=True, default=new_token, editable=False)
    source = models.ForeignKey("configurator.ReferenceItem", verbose_name="manba", null=True, blank=True,
                               on_delete=models.PROTECT, related_name="+")
    pipeline = models.ForeignKey("configurator.Pipeline", null=True, blank=True, on_delete=models.PROTECT,
                                 related_name="+", help_text="Bo'sh bo'lsa asosiy voronka")
    stage = models.ForeignKey("configurator.Stage", verbose_name="kirish etapi", null=True, blank=True,
                              on_delete=models.SET_NULL, related_name="+",
                              help_text="Yangi lid tushadigan etap. Bo'sh — voronkaning birinchi etapi")
    responsible = models.ForeignKey("accounts.User", verbose_name="mas'ul", null=True, blank=True,
                                    on_delete=models.SET_NULL, related_name="+",
                                    help_text="Yangi lid shu operatorga beriladi. Bo'sh — voronka jamoasi navbati")
    tags = models.ManyToManyField("configurator.Tag", verbose_name="teglar", blank=True, related_name="+",
                                  help_text="Shu formadan kelgan lidga avtomatik qo'yiladi")
    is_active = models.BooleanField(default=True)
    submissions = models.PositiveIntegerField(default=0, editable=False)
    last_submission_at = models.DateTimeField(null=True, blank=True, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "sayt formasi"
        verbose_name_plural = "sayt formalari"
        ordering = ["id"]

    def __str__(self):
        return self.name


class MetaPage(models.Model):
    """Facebook/Instagram sahifasi. Lid formasidan kelgan lidni o'qish uchun sahifa tokeni kerak."""

    page_id = models.CharField(max_length=40, unique=True)
    name = models.CharField("nomi", max_length=120)
    access_token = models.TextField("sahifa tokeni", help_text="Faqat yoziladi, API'da qaytarilmaydi")
    source = models.ForeignKey("configurator.ReferenceItem", verbose_name="manba", null=True, blank=True,
                               on_delete=models.PROTECT, related_name="+")
    pipeline = models.ForeignKey("configurator.Pipeline", null=True, blank=True, on_delete=models.PROTECT,
                                 related_name="+")
    stage = models.ForeignKey("configurator.Stage", verbose_name="kirish etapi", null=True, blank=True,
                              on_delete=models.SET_NULL, related_name="+",
                              help_text="Yangi lid tushadigan etap. Bo'sh — voronkaning birinchi etapi")
    responsible = models.ForeignKey("accounts.User", verbose_name="mas'ul", null=True, blank=True,
                                    on_delete=models.SET_NULL, related_name="+",
                                    help_text="Yangi lid shu operatorga beriladi. Bo'sh — voronka jamoasi navbati")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Meta sahifa"
        verbose_name_plural = "Meta sahifalar"

    def __str__(self):
        return self.name


class MetaLeadStatus(models.TextChoices):
    PENDING = "pending", "Navbatda"
    DONE = "done", "Qabul qilindi"
    FAILED = "failed", "Xato"
    SKIPPED = "skipped", "O'tkazib yuborildi"


class MetaLead(models.Model):
    """Meta'dan kelgan har bir leadgen — takror kelsa ikki marta yaratilmaydi (leadgen_id unique)."""

    leadgen_id = models.CharField(max_length=40, unique=True)
    page_id = models.CharField(max_length=40, db_index=True)
    form_id = models.CharField(max_length=40, blank=True)
    status = models.CharField(max_length=10, choices=MetaLeadStatus.choices, default=MetaLeadStatus.PENDING)
    error = models.CharField(max_length=300, blank=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    lead = models.ForeignKey("crm.Lead", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    raw = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    processed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Meta lid"
        verbose_name_plural = "Meta lidlar"
        ordering = ["-created_at"]
