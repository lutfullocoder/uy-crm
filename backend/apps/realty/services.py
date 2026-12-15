"""Bron va sotuv qoidalari (TZ 6, 3.5).

- Bitta kvartirani ikki kishiga bron qilib bo'lmaydi: kvartira qatori qulflanadi (select_for_update)
  + bazada "bitta faol bron" unique constraint.
- Bron muddati tugasa kvartira avtomatik bo'shaydi; uzaytirish — faqat ROP.
- Bekor qilish: ofis menejeri so'raydi, ROP tasdiqlaydi, qaytarilgan pul yoziladi, kvartira yana bo'sh.
"""
from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db import IntegrityError, transaction
from django.db.models import QuerySet
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Role, User
from apps.configurator.models import CompanySettings, Product
from apps.crm.models import EventKind, Lead
from apps.crm.services import log_event, touch, visible_leads

from .models import Apartment, Booking, DealStatus, Sale, UnitStatus

CENT = Decimal("0.01")


class UnitTaken(ValidationError):
    status_code = 409
    default_detail = "Bu kvartira band (bron yoki sotilgan)."


def _apt_ref(apt: Apartment) -> dict:
    return {"apartment_id": apt.id, "apartment": f"{apt.building.name}, {apt.number}-xonadon",
            "project": apt.building.project.name}


def _money(value) -> str:
    return str(Decimal(value).quantize(CENT))


def _require_realty() -> None:
    if not CompanySettings.get().realty_enabled:
        raise ValidationError({"detail": "Ko'chmas mulk moduli o'chirilgan (Sozlamalar → Umumiy). "
                                         "Sotuvni mahsulot bilan yozing."})


def _require_seller(by: User) -> None:
    if by.role not in (Role.OFFICE_MANAGER, Role.ROP):
        raise PermissionDenied("Bron va sotuvni ofis menejeri yoki ROP qiladi.")


def _require_open_lead(lead: Lead) -> None:
    if lead.closed_at is not None:
        raise ValidationError({"lead": "Yopilgan lid uchun bron yoki sotuv qilib bo'lmaydi."})


def _lock_apartment(apartment_id: int) -> Apartment:
    return Apartment.objects.select_for_update().select_related("building__project").get(pk=apartment_id)


def visible_bookings(user: User) -> QuerySet[Booking]:
    qs = Booking.objects.all()
    return qs if user.role == Role.ROP else qs.filter(lead__in=visible_leads(user))


def visible_sales(user: User) -> QuerySet[Sale]:
    qs = Sale.objects.all()
    return qs if user.role == Role.ROP else qs.filter(lead__in=visible_leads(user))


# ---------- narx ----------

def compute_total(area: Decimal, price_per_m2: Decimal) -> Decimal:
    return (Decimal(area) * Decimal(price_per_m2)).quantize(CENT, rounding=ROUND_HALF_UP)


def installment_plan(price: Decimal, down_payment: Decimal, months: int) -> dict:
    """Bo'lib to'lash hisobi: boshlang'ich to'lov, oylar soni, oylik summa. Oxirgi oy qoldiqni yopadi."""
    price, down_payment = Decimal(price), Decimal(down_payment)
    if months < 1 or months > 120:
        raise ValidationError({"months": "1 dan 120 oygacha."})
    if down_payment < 0 or down_payment > price:
        raise ValidationError({"down_payment": "Boshlang'ich to'lov 0 va narx orasida bo'lsin."})
    rest = price - down_payment
    monthly = (rest / months).quantize(CENT, rounding=ROUND_HALF_UP)
    last = rest - monthly * (months - 1)
    return {"price": _money(price), "down_payment": _money(down_payment), "months": months,
            "monthly": _money(monthly), "last_month": _money(last),
            "down_payment_percent": _money(down_payment * 100 / price if price else 0)}


# ---------- bron muddati ----------

def expire_due_bookings(now=None) -> int:
    """Muddati o'tgan bronlarni yopadi va kvartirani bo'shatadi. Celery bo'lmasa ham ishlashi uchun
    shaxmatka va bron so'rovlaridan oldin chaqiriladi; keyin Celery beat har daqiqada chaqiradi."""
    now = now or timezone.now()
    count = 0
    for booking_id in Booking.objects.filter(status=DealStatus.ACTIVE, expires_at__lt=now) \
            .values_list("id", flat=True):
        with transaction.atomic():
            booking = Booking.objects.select_for_update(skip_locked=True).filter(
                pk=booking_id, status=DealStatus.ACTIVE, expires_at__lt=now).first()
            if booking is None:
                continue
            apt = _lock_apartment(booking.apartment_id)
            booking.status = DealStatus.EXPIRED
            booking.save(update_fields=["status", "updated_at"])
            if apt.status == UnitStatus.BOOKED:
                apt.status = UnitStatus.AVAILABLE
                apt.save(update_fields=["status", "updated_at"])
            log_event(booking.lead, EventKind.BOOKING_EXPIRED, None, booking_id=booking.id, **_apt_ref(apt))
            count += 1
    return count


# ---------- bron ----------

@transaction.atomic
def create_booking(apartment: Apartment, lead: Lead, by: User, *, amount: Decimal, days: int | None = None,
                   currency: str | None = None) -> Booking:
    _require_realty()
    _require_seller(by)
    _require_open_lead(lead)
    if amount is None or Decimal(amount) <= 0:
        raise ValidationError({"amount": "Bron summasi 0 dan katta bo'lsin."})
    days = days or CompanySettings.get().booking_days
    if by.role != Role.ROP and days > CompanySettings.get().booking_days:
        raise PermissionDenied("Uzoqroq muddatga bronni faqat ROP qiladi.")
    expire_due_bookings()
    apt = _lock_apartment(apartment.pk)
    if apt.status != UnitStatus.AVAILABLE:
        raise UnitTaken()
    currency = currency or apt.currency
    try:
        with transaction.atomic():
            booking = Booking.objects.create(apartment=apt, lead=lead, amount=amount, currency=currency,
                                             expires_at=timezone.now() + timedelta(days=days), created_by=by)
    except IntegrityError:
        raise UnitTaken() from None
    apt.status = UnitStatus.BOOKED
    apt.save(update_fields=["status", "updated_at"])
    log_event(lead, EventKind.BOOKING_CREATED, by, booking_id=booking.id, amount=_money(amount), currency=currency,
              expires_at=booking.expires_at.isoformat(), **_apt_ref(apt))
    touch(lead)
    return booking


@transaction.atomic
def extend_booking(booking: Booking, by: User, days: int) -> Booking:
    if by.role != Role.ROP:
        raise PermissionDenied("Bronni faqat ROP uzaytiradi.")
    booking = Booking.objects.select_for_update().get(pk=booking.pk)
    if booking.status != DealStatus.ACTIVE:
        raise ValidationError({"status": "Faqat faol bron uzaytiriladi."})
    if not 1 <= days <= 90:
        raise ValidationError({"days": "1 dan 90 kungacha."})
    booking.expires_at = max(booking.expires_at, timezone.now()) + timedelta(days=days)
    booking.extended_count += 1
    booking.save()
    log_event(booking.lead, EventKind.BOOKING_EXTENDED, by, booking_id=booking.id, days=days,
              expires_at=booking.expires_at.isoformat())
    return booking


# ---------- sotuv ----------

@transaction.atomic
def create_sale(apartment: Apartment, lead: Lead, by: User, *, price: Decimal) -> Sale:
    """Sotuv. Kvartira bo'sh bo'lsa yoki shu lidning faol broni bo'lsa sotiladi (bron 'sotuvga aylanadi').
    Chegirma limitdan oshsa faqat ROP sotadi (TZ 6)."""
    _require_realty()
    _require_seller(by)
    _require_open_lead(lead)
    expire_due_bookings()
    apt = _lock_apartment(apartment.pk)
    booking = None
    if apt.status == UnitStatus.BOOKED:
        booking = Booking.objects.select_for_update().filter(apartment=apt, status=DealStatus.ACTIVE).first()
        if booking is None or booking.lead_id != lead.id:
            raise UnitTaken("Kvartira boshqa mijozga bron qilingan.")
    elif apt.status != UnitStatus.AVAILABLE:
        raise UnitTaken()
    price = Decimal(price)
    if price <= 0:
        raise ValidationError({"price": "Narx 0 dan katta bo'lsin."})
    discount = _discount(apt.total_price, price)
    if discount > CompanySettings.get().max_discount_percent and by.role != Role.ROP:
        raise PermissionDenied(f"Chegirma {discount}% — limitdan oshdi. ROP tasdiqlashi kerak.")
    try:
        with transaction.atomic():
            sale = Sale.objects.create(apartment=apt, lead=lead, list_price=apt.total_price, price=price,
                                       currency=apt.currency, discount_percent=discount, booking=booking,
                                       created_by=by)
    except IntegrityError:
        raise UnitTaken() from None
    if booking is not None:
        booking.status = DealStatus.CONVERTED
        booking.save(update_fields=["status", "updated_at"])
    apt.status = UnitStatus.SOLD
    apt.save(update_fields=["status", "updated_at"])
    log_event(lead, EventKind.SALE_CREATED, by, sale_id=sale.id, price=_money(price), currency=apt.currency,
              discount_percent=_money(discount), **_apt_ref(apt))
    touch(lead)
    return sale


def _discount(list_price: Decimal, price: Decimal) -> Decimal:
    if list_price and price < list_price:
        return ((list_price - price) * 100 / list_price).quantize(CENT, rounding=ROUND_HALF_UP)
    return Decimal(0)


@transaction.atomic
def create_product_sale(product: Product, lead: Lead, by: User, *, price: Decimal | None = None) -> Sale:
    """Kvartirasiz sotuv: mahsulot yoki xizmat (kurs, tarif, tovar). Narx berilmasa — mahsulot narxi.
    Chegirma va limit kvartira sotuvi bilan bir xil qoida (TZ 6)."""
    _require_seller(by)
    _require_open_lead(lead)
    if not product.is_active:
        raise ValidationError({"product": "Mahsulot faol emas."})
    price = Decimal(price) if price is not None else Decimal(product.price)
    if price <= 0:
        raise ValidationError({"price": "Narx 0 dan katta bo'lsin."})
    discount = _discount(product.price, price)
    if discount > CompanySettings.get().max_discount_percent and by.role != Role.ROP:
        raise PermissionDenied(f"Chegirma {discount}% — limitdan oshdi. ROP tasdiqlashi kerak.")
    sale = Sale.objects.create(product=product, lead=lead, list_price=product.price, price=price,
                               currency=product.currency, discount_percent=discount, created_by=by)
    log_event(lead, EventKind.SALE_CREATED, by, sale_id=sale.id, price=_money(price), currency=product.currency,
              discount_percent=_money(discount), product_id=product.id, product=product.name)
    touch(lead)
    return sale


def deal_subject(sale: Sale) -> str:
    """Sotuv nimasi: kvartira yoki mahsulot nomi (ro'yxat, shartnoma, hisobot uchun)."""
    if sale.apartment_id:
        apt = sale.apartment
        return f"{apt.building.project.name}, {apt.building.name}, {apt.number}-xonadon"
    return sale.product.name if sale.product_id else ""


# ---------- bekor qilish ----------

def _deal_kind(obj) -> str:
    return "booking" if isinstance(obj, Booking) else "sale"


@transaction.atomic
def request_cancel(obj: Booking | Sale, by: User, *, reason: str, refund_amount: Decimal | None) -> Booking | Sale:
    """Ofis menejeri so'raydi -> ROP tasdiqlaydi. ROP o'zi so'rasa darhol bekor bo'ladi."""
    _require_seller(by)
    obj = type(obj).objects.select_for_update().get(pk=obj.pk)
    if obj.status != DealStatus.ACTIVE:
        raise ValidationError({"status": "Faqat faol bron yoki sotuv bekor qilinadi."})
    reason = (reason or "").strip()
    if not reason:
        raise ValidationError({"reason": "Sababni yozing."})
    if refund_amount is not None and Decimal(refund_amount) < 0:
        raise ValidationError({"refund_amount": "Manfiy bo'lmasin."})
    obj.cancel_reason, obj.refund_amount = reason, refund_amount
    obj.cancel_requested_at, obj.cancel_requested_by = timezone.now(), by
    obj.save()
    if by.role == Role.ROP:
        return approve_cancel(obj, by)
    log_event(obj.lead, EventKind.CANCEL_REQUESTED, by, deal=_deal_kind(obj), deal_id=obj.id, reason=reason,
              refund_amount=_money(refund_amount) if refund_amount is not None else None)
    return obj


@transaction.atomic
def approve_cancel(obj: Booking | Sale, by: User) -> Booking | Sale:
    if by.role != Role.ROP:
        raise PermissionDenied("Bekor qilishni faqat ROP tasdiqlaydi.")
    obj = type(obj).objects.select_for_update().get(pk=obj.pk)
    if obj.status != DealStatus.ACTIVE or obj.cancel_requested_at is None:
        raise ValidationError({"status": "Bekor qilish so'rovi yo'q."})
    # Mahsulot sotuvida kvartira yo'q — bo'shatiladigan narsa ham yo'q.
    apt = _lock_apartment(obj.apartment_id) if obj.apartment_id else None
    obj.status = DealStatus.CANCELLED
    obj.cancelled_at, obj.cancelled_by = timezone.now(), by
    obj.save()
    if apt is not None:
        apt.status = UnitStatus.AVAILABLE
        apt.save(update_fields=["status", "updated_at"])
    kind = EventKind.BOOKING_CANCELLED if isinstance(obj, Booking) else EventKind.SALE_CANCELLED
    ref = _apt_ref(apt) if apt is not None else {"product_id": obj.product_id, "product": obj.product.name}
    log_event(obj.lead, kind, by, id=obj.id, reason=obj.cancel_reason,
              refund_amount=_money(obj.refund_amount) if obj.refund_amount is not None else None, **ref)
    return obj


@transaction.atomic
def reject_cancel(obj: Booking | Sale, by: User) -> Booking | Sale:
    if by.role != Role.ROP:
        raise PermissionDenied("Faqat ROP.")
    obj = type(obj).objects.select_for_update().get(pk=obj.pk)
    if obj.cancel_requested_at is None or obj.status != DealStatus.ACTIVE:
        raise ValidationError({"status": "Bekor qilish so'rovi yo'q."})
    log_event(obj.lead, EventKind.CANCEL_REJECTED, by, deal=_deal_kind(obj), deal_id=obj.id, reason=obj.cancel_reason)
    obj.cancel_reason, obj.refund_amount, obj.cancel_requested_at, obj.cancel_requested_by = "", None, None, None
    obj.save()
    return obj


# ---------- crm etap shartlari va o'tish oynasi ----------

def check_active_booking(lead: Lead) -> str | None:
    expire_due_bookings()
    ok = Booking.objects.filter(lead=lead, status=DealStatus.ACTIVE).exists()
    return None if ok else "Kvartirani bron qiling (kvartira, summa)."


def check_sale(lead: Lead) -> str | None:
    ok = Sale.objects.filter(lead=lead, status=DealStatus.ACTIVE).exists()
    return None if ok else "Sotuvni belgilang (mahsulot yoki kvartira, narx)."


def create_from_move_dialog(lead: Lead, extras: dict, by: User) -> None:
    if extras.get("booking"):
        b = extras["booking"]
        create_booking(b["apartment"], lead, by, amount=b["amount"], days=b.get("days"))
    if extras.get("sale"):
        s = extras["sale"]
        if s.get("product") is not None:
            create_product_sale(s["product"], lead, by, price=s.get("price"))
        else:
            create_sale(s["apartment"], lead, by, price=s["price"])
