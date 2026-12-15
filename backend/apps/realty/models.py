"""Qurilish modullari (TZ 6): loyiha -> blok -> podyezd -> qavat -> kvartira, bron va sotuv."""
from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel

MONEY = dict(max_digits=18, decimal_places=2)


class Currency(models.TextChoices):
    USD = "USD", "Dollar"
    UZS = "UZS", "So'm"


class Project(TimeStampedModel):
    name = models.CharField("nomi", max_length=160, unique=True)
    address = models.CharField("manzil", max_length=300, blank=True)
    description = models.TextField("tavsif", blank=True)
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = "loyiha"
        verbose_name_plural = "loyihalar"
        ordering = ["order", "id"]

    def __str__(self):
        return self.name


class Building(TimeStampedModel):
    project = models.ForeignKey(Project, verbose_name="loyiha", related_name="buildings", on_delete=models.PROTECT)
    name = models.CharField("blok", max_length=80)
    floors = models.PositiveSmallIntegerField("qavatlar soni", default=1)
    delivery_date = models.DateField("topshirish muddati", null=True, blank=True)
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = "blok"
        verbose_name_plural = "bloklar"
        ordering = ["project", "order", "id"]
        constraints = [models.UniqueConstraint(fields=["project", "name"], name="uniq_building_name")]

    def __str__(self):
        return f"{self.project} / {self.name}"


class Entrance(models.Model):
    building = models.ForeignKey(Building, related_name="entrances", on_delete=models.CASCADE)
    number = models.PositiveSmallIntegerField("podyezd")

    class Meta:
        verbose_name = "podyezd"
        verbose_name_plural = "podyezdlar"
        ordering = ["building", "number"]
        constraints = [models.UniqueConstraint(fields=["building", "number"], name="uniq_entrance")]

    def __str__(self):
        return f"{self.building} / {self.number}-podyezd"


class UnitKind(models.TextChoices):
    APARTMENT = "apartment", "Kvartira"
    COMMERCIAL = "commercial", "Tijorat joyi"
    PARKING = "parking", "Parkovka"


class UnitStatus(models.TextChoices):
    AVAILABLE = "available", "Bo'sh"
    BOOKED = "booked", "Bron"
    SOLD = "sold", "Sotilgan"
    NOT_FOR_SALE = "not_for_sale", "Sotuvda emas"


class Renovation(models.TextChoices):
    SHELL = "shell", "Karobka"
    WHITE_BOX = "white_box", "Qora suvoq / oq karobka"
    RENOVATED = "renovated", "Ta'mirli"


def layout_upload_to(instance, filename):
    return f"layouts/{instance.building_id}/{filename}"


class Apartment(TimeStampedModel):
    building = models.ForeignKey(Building, verbose_name="blok", related_name="apartments", on_delete=models.PROTECT)
    entrance = models.ForeignKey(Entrance, verbose_name="podyezd", null=True, blank=True,
                                 related_name="apartments", on_delete=models.PROTECT)
    floor = models.SmallIntegerField("qavat")
    number = models.CharField("raqam", max_length=20)
    kind = models.CharField("turi", max_length=12, choices=UnitKind.choices, default=UnitKind.APARTMENT)
    rooms = models.PositiveSmallIntegerField("xonalar", default=0)
    area = models.DecimalField("maydon (m²)", max_digits=8, decimal_places=2)
    price_per_m2 = models.DecimalField("m² narxi", **MONEY)
    total_price = models.DecimalField("umumiy narx", **MONEY)
    currency = models.CharField("valyuta", max_length=3, choices=Currency.choices, default=Currency.USD)
    renovation = models.CharField("ta'mir holati", max_length=12, choices=Renovation.choices, blank=True)
    delivery_date = models.DateField("topshirish muddati", null=True, blank=True,
                                     help_text="Bo'sh bo'lsa blokniki olinadi")
    layout = models.FileField("planirovka", upload_to=layout_upload_to, blank=True)
    status = models.CharField("holat", max_length=14, choices=UnitStatus.choices, default=UnitStatus.AVAILABLE,
                              db_index=True)

    class Meta:
        verbose_name = "kvartira"
        verbose_name_plural = "kvartiralar"
        ordering = ["building", "-floor", "number"]
        constraints = [
            models.UniqueConstraint(fields=["building", "number"], name="uniq_apartment_number"),
            models.CheckConstraint(condition=Q(area__gt=0), name="apartment_area_positive"),
            models.CheckConstraint(condition=Q(total_price__gte=0) & Q(price_per_m2__gte=0),
                                   name="apartment_price_non_negative"),
        ]
        indexes = [models.Index(fields=["building", "status"]), models.Index(fields=["rooms", "status"])]

    def __str__(self):
        return f"{self.building} / {self.number}"


class DealStatus(models.TextChoices):
    ACTIVE = "active", "Faol"
    EXPIRED = "expired", "Muddati tugadi"
    CANCELLED = "cancelled", "Bekor qilindi"
    CONVERTED = "converted", "Sotuvga aylandi"


class CancelRequestMixin(models.Model):
    """Bekor qilish: ofis menejeri so'raydi, ROP tasdiqlaydi (TZ 3.5). Qaytarilgan pul yoziladi."""

    cancel_reason = models.CharField("bekor qilish sababi", max_length=300, blank=True)
    refund_amount = models.DecimalField("qaytarilgan pul", null=True, blank=True, **MONEY)
    cancel_requested_at = models.DateTimeField(null=True, blank=True)
    cancel_requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                            on_delete=models.SET_NULL, related_name="+")
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                     on_delete=models.SET_NULL, related_name="+", help_text="Tasdiqlagan ROP")

    class Meta:
        abstract = True


class Booking(CancelRequestMixin, TimeStampedModel):
    apartment = models.ForeignKey(Apartment, verbose_name="kvartira", related_name="bookings",
                                  on_delete=models.PROTECT)
    lead = models.ForeignKey("crm.Lead", verbose_name="lid", related_name="bookings", on_delete=models.PROTECT)
    amount = models.DecimalField("bron summasi", **MONEY)
    currency = models.CharField("valyuta", max_length=3, choices=Currency.choices)
    expires_at = models.DateTimeField("bron muddati")
    status = models.CharField("holat", max_length=10, choices=DealStatus.choices, default=DealStatus.ACTIVE)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    extended_count = models.PositiveSmallIntegerField(default=0)

    class Meta:
        verbose_name = "bron"
        verbose_name_plural = "bronlar"
        ordering = ["-created_at"]
        constraints = [
            # Baza darajasidagi qulf: bitta kvartirada bir vaqtda faqat bitta faol bron (TZ 6).
            models.UniqueConstraint(fields=["apartment"], condition=Q(status="active"), name="one_active_booking"),
            models.CheckConstraint(condition=Q(amount__gt=0), name="booking_amount_positive"),
        ]
        indexes = [models.Index(fields=["status", "expires_at"]), models.Index(fields=["lead", "status"])]


class Sale(CancelRequestMixin, TimeStampedModel):
    """Sotuv fakti: kvartira (Ko'chmas mulk) yoki mahsulot (kurs, xizmat, tovar) — kamida bittasi.
    Shartnoma, to'lov grafigi, Ish stoli va hisobotlar shu yozuvdan hisoblanadi."""

    apartment = models.ForeignKey(Apartment, verbose_name="kvartira", related_name="sales", on_delete=models.PROTECT,
                                  null=True, blank=True)
    product = models.ForeignKey("configurator.Product", verbose_name="mahsulot", related_name="sales",
                                on_delete=models.PROTECT, null=True, blank=True)
    lead = models.ForeignKey("crm.Lead", verbose_name="lid", related_name="sales", on_delete=models.PROTECT)
    list_price = models.DecimalField("prays narxi", **MONEY)
    price = models.DecimalField("sotilgan narx", **MONEY)
    currency = models.CharField("valyuta", max_length=3, choices=Currency.choices)
    discount_percent = models.DecimalField("chegirma %", max_digits=5, decimal_places=2, default=0)
    booking = models.OneToOneField(Booking, null=True, blank=True, on_delete=models.SET_NULL, related_name="sale")
    status = models.CharField("holat", max_length=10, choices=DealStatus.choices, default=DealStatus.ACTIVE)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        verbose_name = "sotuv"
        verbose_name_plural = "sotuvlar"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["apartment"], condition=Q(status="active"), name="one_active_sale"),
            models.CheckConstraint(condition=Q(price__gt=0), name="sale_price_positive"),
            models.CheckConstraint(condition=Q(apartment__isnull=False) | Q(product__isnull=False),
                                   name="sale_has_subject"),
        ]
        indexes = [models.Index(fields=["lead", "status"])]
