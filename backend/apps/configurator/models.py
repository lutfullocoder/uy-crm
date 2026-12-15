"""Sozlamalar konstruktori. TZ 3.6: etap, maydon va sabablar kodga yozilmaydi — shu jadvallarda turadi,
ROP ularni dasturchisiz qo'shadi, nomini o'zgartiradi, tartiblaydi va o'chiradi (soft delete)."""
from datetime import time

from django.core.exceptions import ValidationError
from django.db import models

from apps.common.models import MONEY, Currency, OrderedActiveModel

HEX_COLOR_HELP = "#RRGGBB ko'rinishida"


class Pipeline(OrderedActiveModel):
    name = models.CharField("nomi", max_length=120)

    class Meta(OrderedActiveModel.Meta):
        verbose_name = "voronka"
        verbose_name_plural = "voronkalar"

    def __str__(self):
        return self.name


class FieldType(models.TextChoices):
    TEXT = "text", "Matn"
    NUMBER = "number", "Son"
    DATE = "date", "Sana"
    SELECT = "select", "Ro'yxat (bitta)"
    MULTISELECT = "multiselect", "Ro'yxat (bir nechta)"
    CHECKBOX = "checkbox", "Belgi"
    LONG_TEXT = "long_text", "Uzun matn"
    MONEY = "money", "Summa"
    PHONE = "phone", "Telefon"
    URL = "url", "Havola"
    USER = "user", "Xodim"
    FORMULA = "formula", "Formula (hisoblanadi)"


NUMERIC_TYPES = ("number", "money", "formula")


class FieldAccess(models.TextChoices):
    """Maydon rol uchun: tahrirlaydi, faqat ko'radi yoki yashirin (kartochka TZ 2)."""

    EDIT = "edit", "Tahrirlaydi"
    VIEW = "view", "Faqat ko'radi"
    HIDDEN = "hidden", "Yashirin"


# ROP har doim tahrirlaydi; qolgan rollar uchun sozlanmagan bo'lsa bo'lim bo'yicha sukut.
DEFAULT_ACCESS = {
    "operator": {"operator": "edit", "office_manager": "edit"},
    "office": {"operator": "hidden", "office_manager": "edit"},
}


class CardSection(models.TextChoices):
    """Maydon qaysi kartochkada turadi. Ofis bo'limini operator ko'rmaydi (TZ 12)."""

    OPERATOR = "operator", "Operator kartochkasi"
    OFFICE = "office", "Ofis kartochkasi"


class CustomField(OrderedActiveModel):
    name = models.CharField("nomi", max_length=120)
    code = models.SlugField("kod", max_length=60, unique=True,
                            help_text="API va custom_data ichidagi kalit. Yaratilgandan keyin o'zgarmaydi.")
    field_type = models.CharField("turi", max_length=20, choices=FieldType.choices)
    section = models.CharField("bo'lim", max_length=20, choices=CardSection.choices, default=CardSection.OPERATOR)
    group = models.CharField("guruh", max_length=60, blank=True, help_text="Masalan: Mijoz, Qidirayotgan uy, Oila")
    options = models.JSONField("variantlar", default=list, blank=True,
                               help_text="select / multiselect uchun satrlar ro'yxati")
    is_required = models.BooleanField("har doim majburiy", default=False)
    access = models.JSONField("rollar uchun ruxsat", default=dict, blank=True,
                              help_text='{"operator": "edit|view|hidden", "office_manager": ...}; '
                                        "bo'sh bo'lsa bo'lim bo'yicha sukut")
    formula = models.CharField("formula", max_length=300, blank=True,
                               help_text="Faqat formula turida: maydon kodlari, raqamlar va + - * / ( ). "
                                         "Masalan: budget_usd - paid_usd")

    class Meta(OrderedActiveModel.Meta):
        verbose_name = "qo'shimcha maydon"
        verbose_name_plural = "qo'shimcha maydonlar"

    def clean(self):
        if self.field_type in (FieldType.SELECT, FieldType.MULTISELECT):
            if not self.options or not all(isinstance(o, str) and o.strip() for o in self.options):
                raise ValidationError({"options": "Ro'yxat turidagi maydonga kamida bitta variant kerak."})
        elif self.options:
            raise ValidationError({"options": "Variantlar faqat ro'yxat turidagi maydonga beriladi."})
        access = self.access or {}
        if not isinstance(access, dict) or any(
                role not in ("operator", "office_manager") or value not in FieldAccess.values
                for role, value in access.items()):
            raise ValidationError({"access": "Kalit: operator / office_manager, qiymat: edit / view / hidden."})
        if self.field_type == FieldType.FORMULA:
            from .formula import FormulaError, parse  # aylana importdan qochish

            try:
                parse(self.formula, exclude=self.code)
            except FormulaError as exc:
                raise ValidationError({"formula": str(exc)}) from None
            if self.is_required:
                raise ValidationError({"is_required": "Formula maydoni hisoblanadi, uni majburiy qilib bo'lmaydi."})
        elif self.formula:
            raise ValidationError({"formula": "Formula faqat formula turidagi maydonga yoziladi."})
        if self.is_required and self.access_for("operator") != FieldAccess.EDIT:
            # Operator to'ldira olmaydigan maydon "har doim majburiy" bo'lsa, u lidni hech qayerga o'tkaza olmaydi.
            raise ValidationError({"is_required": "Operator to'ldira olmaydigan maydon (masalan ofis kartochkasi) "
                                                  "«har doim majburiy» bo'la olmaydi. Kerakli etapda majburiy qiling."})

    def access_for(self, role: str) -> str:
        """Shu rol uchun ruxsat: edit / view / hidden. Formula hech kimga tahrirlanmaydi."""
        if role == "rop":
            value = FieldAccess.EDIT
        else:
            value = (self.access or {}).get(role) or DEFAULT_ACCESS.get(self.section, {}).get(role, FieldAccess.HIDDEN)
        if self.field_type == FieldType.FORMULA and value == FieldAccess.EDIT:
            return FieldAccess.VIEW
        return value

    def __str__(self):
        return self.name


class StageKind(models.TextChoices):
    OPEN = "open", "Ochiq"
    WON = "won", "Muvaffaqiyatli yopildi"
    LOST = "lost", "Yopildi (yo'qotildi)"


class StageRequirement(models.TextChoices):
    """Maydon bo'lmagan majburiy shartlar. Tekshiruvi crm/activity/meetings modullarida."""

    TASK = "task", "Ochiq vazifa (sana, soat)"
    NOTE = "note", "Izoh"
    LOSS_REASON = "loss_reason", "Yo'qotish sababi"
    QUALITY = "quality", "Sifatli yoki sifatsiz belgisi"
    MEETING = "meeting", "Uchrashuv (kun, soat, ofis menejeri)"
    BOOKING = "booking", "Faol bron (kvartira, summa, muddat)"
    SALE = "sale", "Sotuv (kvartira, narx)"


class Stage(OrderedActiveModel):
    pipeline = models.ForeignKey(Pipeline, verbose_name="voronka", related_name="stages", on_delete=models.PROTECT)
    name = models.CharField("nomi", max_length=120)
    color = models.CharField("rang", max_length=7, default="#2F80ED", help_text=HEX_COLOR_HELP)
    kind = models.CharField("turi", max_length=10, choices=StageKind.choices, default=StageKind.OPEN)
    instruction = models.TextField("yo'riqnoma", blank=True, help_text="Etap ichida xodimga ko'rinadigan matn")
    required_fields = models.ManyToManyField(CustomField, verbose_name="majburiy maydonlar", blank=True,
                                             related_name="required_in_stages")
    requirements = models.JSONField("majburiy shartlar", default=list, blank=True,
                                    help_text=f"Variantlar: {', '.join(StageRequirement.values)}")

    class Meta(OrderedActiveModel.Meta):
        verbose_name = "etap"
        verbose_name_plural = "etaplar"
        indexes = [models.Index(fields=["pipeline", "is_active", "order"])]

    def clean(self):
        bad = [r for r in self.requirements if r not in StageRequirement.values]
        if bad:
            raise ValidationError({"requirements": f"Noma'lum shart: {', '.join(map(str, bad))}"})

    def __str__(self):
        return f"{self.pipeline} / {self.name}"


class ReferenceKind(models.TextChoices):
    SOURCE = "source", "Manba"
    OBJECTION = "objection", "E'tiroz"
    REFUSE_REASON = "refuse_reason", "Rad etish sababi"
    UNQUALIFIED_REASON = "unqualified_reason", "Sifatsizlik sababi"
    BUY_REASON = "buy_reason", "Sotib olish sababi"
    NO_BUY_REASON = "no_buy_reason", "Sotib olmaslik sababi"
    CANCEL_REASON = "cancel_reason", "Bron/sotuv bekor qilish sababi"


class ReferenceItem(OrderedActiveModel):
    """Sozlanadigan ro'yxatlar: manbalar, e'tirozlar, sabablar."""

    kind = models.CharField("ro'yxat", max_length=30, choices=ReferenceKind.choices, db_index=True)
    name = models.CharField("nomi", max_length=160)
    color = models.CharField("rang", max_length=7, blank=True, help_text=HEX_COLOR_HELP)

    class Meta(OrderedActiveModel.Meta):
        verbose_name = "ro'yxat varianti"
        verbose_name_plural = "ro'yxat variantlari"
        constraints = [models.UniqueConstraint(fields=["kind", "name"], name="uniq_reference_kind_name")]

    def __str__(self):
        return f"{self.get_kind_display()}: {self.name}"


class Tag(OrderedActiveModel):
    name = models.CharField("nomi", max_length=60, unique=True)
    color = models.CharField("rang", max_length=7, default="#F2B233", help_text=HEX_COLOR_HELP)

    class Meta(OrderedActiveModel.Meta):
        verbose_name = "teg"
        verbose_name_plural = "teglar"

    def __str__(self):
        return self.name


class TaskType(OrderedActiveModel):
    name = models.CharField("nomi", max_length=80, unique=True)
    color = models.CharField("rang", max_length=7, default="#2F80ED", help_text=HEX_COLOR_HELP)

    class Meta(OrderedActiveModel.Meta):
        verbose_name = "vazifa turi"
        verbose_name_plural = "vazifa turlari"

    def __str__(self):
        return self.name


class Product(OrderedActiveModel):
    """Sotiladigan mahsulot yoki xizmat (kurs, tarif, tovar). Sotuv kvartirasiz ham shu orqali yoziladi.
    Narx — prays (sotuvda chegirma shundan hisoblanadi); 0 bo'lsa narx har sotuvda kiritiladi."""

    name = models.CharField("nomi", max_length=160, unique=True)
    price = models.DecimalField("narxi", default=0, **MONEY)
    currency = models.CharField("valyuta", max_length=3, choices=Currency.choices, default=Currency.UZS)
    description = models.TextField("tavsif", blank=True)

    class Meta(OrderedActiveModel.Meta):
        verbose_name = "mahsulot"
        verbose_name_plural = "mahsulotlar"
        constraints = [models.CheckConstraint(condition=models.Q(price__gte=0), name="product_price_non_negative")]

    def __str__(self):
        return self.name


class Script(OrderedActiveModel):
    """Suhbat skripti (TZ 12, lid kartasidagi "Skript" tugmasi). Etapsiz — umumiy, hamma etapda ko'rinadi."""

    title = models.CharField("nomi", max_length=120)
    body = models.TextField("matn")
    stage = models.ForeignKey(Stage, verbose_name="etap", null=True, blank=True, on_delete=models.SET_NULL,
                              related_name="scripts")

    class Meta(OrderedActiveModel.Meta):
        verbose_name = "skript"
        verbose_name_plural = "skriptlar"

    def __str__(self):
        return self.title


def default_work_days():
    return [0, 1, 2, 3, 4, 5]


class CompanySettings(models.Model):
    """Bitta qatorli umumiy sozlamalar (ROP o'zgartiradi)."""

    stale_lead_days = models.PositiveSmallIntegerField(
        "eski lid (kun)", default=14, help_text="Shuncha kun harakat bo'lmasa lid 'Eski' hisoblanadi")
    booking_days = models.PositiveSmallIntegerField("bron muddati (kun)", default=3)
    max_discount_percent = models.DecimalField(
        "chegirma limiti (%)", max_digits=5, decimal_places=2, default=0,
        help_text="Ofis menejeri shu foizgacha chegirma bera oladi; undan oshsa — faqat ROP")
    work_start = models.TimeField("ish boshlanishi", default=time(9))
    work_end = models.TimeField("ish tugashi", default=time(18))
    work_days = models.JSONField("ish kunlari", default=default_work_days,
                                 help_text="0 — dushanba ... 6 — yakshanba")
    first_call_minutes = models.PositiveSmallIntegerField(
        "yangi lidga qo'ng'iroq (daqiqa)", default=5, help_text="Taqsimlangan lidga shuncha daqiqalik vazifa qo'yiladi")
    task_reminder_minutes = models.PositiveSmallIntegerField("vazifadan oldin eslatma (daqiqa)", default=15)
    overdue_alert_minutes = models.PositiveSmallIntegerField(
        "kechikish ROP'ga (daqiqa)", default=30, help_text="Vazifa shuncha kechiksa ROP'ga xabar boradi")
    meeting_reminder_minutes = models.PositiveSmallIntegerField("uchrashuvdan oldin eslatma (daqiqa)", default=60)
    payment_reminder_days = models.PositiveSmallIntegerField(
        "to'lovdan oldin eslatma (kun)", default=3, help_text="To'lov sanasidan shuncha kun oldin eslatiladi")
    realty_enabled = models.BooleanField(
        "Ko'chmas mulk moduli", default=True,
        help_text="Shaxmatka, kvartira, bron. O'chiq bo'lsa sotuv faqat mahsulot bilan (kurs, xizmat)")
    preset = models.CharField("soha shabloni", max_length=20, blank=True,
                              help_text="Oxirgi qo'llangan shablon: uy, kurs, umumiy")
    daily_report_time = models.TimeField("kunlik hisobot vaqti", default=time(19),
                                         help_text="Shu vaqtdan keyin ROP'ga Telegram'da kunlik hisobot boradi")

    class Meta:
        verbose_name = "umumiy sozlamalar"
        verbose_name_plural = "umumiy sozlamalar"

    @classmethod
    def get(cls) -> "CompanySettings":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)
