"""Shartnoma va to'lov qoidalari (TZ 6). View'lar faqat shu funksiyalarni chaqiradi.

- Shartnoma faol sotuvdan tuziladi (bitta sotuv — bitta shartnoma), narx va valyuta sotuvdan olinadi.
- Grafik loyiha holatida tuziladi va o'zgaradi; imzolangandan keyin o'zgarmaydi.
- To'lovni ofis menejeri kiritadi (chek bilan), ROP tasdiqlaydi; tasdiqlangan to'lovlar grafik qatorlariga
  muddat tartibida taqsimlanadi. Hammasi to'lansa shartnoma 'Yakunlandi'.
- Sotuv bekor qilinsa shartnoma ham bekor bo'ladi (crm voqeasi orqali).
"""
import calendar
import logging
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.core.files.base import ContentFile
from django.db import transaction
from django.db.models import F, QuerySet, Sum
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Role, User
from apps.activity.models import Task
from apps.automation.models import NotificationKind
from apps.automation.services import lead_title, notify, notify_rops
from apps.configurator.models import CompanySettings, TaskType
from apps.crm.models import EventKind, LeadEvent
from apps.crm.services import log_event, visible_leads
from apps.realty.models import DealStatus, Sale

from . import docx
from .models import (Contract, ContractSequence, ContractStatus, ContractTemplate, Payment, PaymentStatus,
                     ScheduleItem)

log = logging.getLogger(__name__)
CENT = Decimal("0.01")
RECEIPT_MAX_MB = 10
RECEIPT_SIGNATURES = {b"%PDF": "pdf", b"\xff\xd8\xff": "jpg", b"\x89PNG": "png"}


def money(value) -> str:
    return str(Decimal(value).quantize(CENT))


def require_seller(by: User) -> None:
    if by.role not in (Role.OFFICE_MANAGER, Role.ROP):
        raise PermissionDenied("Shartnoma va to'lovni ofis menejeri yoki ROP kiritadi.")


def visible_contracts(user: User) -> QuerySet[Contract]:
    qs = Contract.objects.select_related("lead__contact", "sale__apartment__building__project", "sale__product") \
        .prefetch_related("lead__contact__phones")
    return qs if user.is_rop else qs.filter(lead__in=visible_leads(user))


def visible_payments(user: User) -> QuerySet[Payment]:
    qs = Payment.objects.select_related("contract", "created_by")
    return qs if user.is_rop else qs.filter(contract__lead__in=visible_leads(user))


# ---------- grafik ----------

def add_months(d: date, months: int) -> date:
    """31-yanvar + 1 oy = 28/29-fevral (oy oxiridan oshmaydi)."""
    m = d.month - 1 + months
    year, month = d.year + m // 12, m % 12 + 1
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))


def build_schedule(price: Decimal, down_payment: Decimal, months: int, contract_date: date,
                   first_due_date: date | None) -> list[tuple[int, date, Decimal]]:
    """[(tartib, sana, summa)]. 0 — boshlang'ich to'lov (shartnoma kuni). Oylik summa yaxlitlanadi,
    oxirgi oy qoldiqni yopadi — jami har doim shartnoma summasiga teng."""
    price, down_payment = Decimal(price), Decimal(down_payment)
    if price <= 0:
        raise ValidationError({"price": "Summa 0 dan katta bo'lsin."})
    if down_payment < 0 or down_payment > price:
        raise ValidationError({"down_payment": "Boshlang'ich to'lov 0 va shartnoma summasi orasida bo'lsin."})
    if months > 120:
        raise ValidationError({"months": "Ko'pi bilan 120 oy."})
    rest = price - down_payment
    if months == 0 and rest > 0:
        raise ValidationError({"months": "Bo'lib to'lanmasa boshlang'ich to'lov butun summaga teng bo'lsin."})
    if months > 0 and rest == 0:
        raise ValidationError({"months": "Hammasi boshlang'ich to'lovda to'lansa oylar soni 0 bo'lsin."})
    items = []
    if down_payment > 0:
        items.append((0, contract_date, down_payment))
    if months:
        # Har oy bitta tayanch sanadan hisoblanadi: 31-yanvar -> 28-fevral -> 31-mart (28 ga siljimaydi).
        anchor, shift = (first_due_date, 0) if first_due_date else (contract_date, 1)
        if anchor < contract_date:
            raise ValidationError({"first_due_date": "Birinchi to'lov shartnoma sanasidan oldin bo'lmasin."})
        monthly = (rest / months).quantize(CENT, rounding=ROUND_HALF_UP)
        for i in range(months):
            amount = monthly if i < months - 1 else rest - monthly * (months - 1)
            items.append((i + 1, add_months(anchor, i + shift), amount))
    if any(a <= 0 for _, _, a in items):
        raise ValidationError({"months": "Oylar soni juda ko'p: oylik summa 0 bo'lib qoldi."})
    return items


def _save_schedule(contract: Contract, items) -> None:
    contract.schedule.all().delete()
    ScheduleItem.objects.bulk_create([ScheduleItem(contract=contract, number=n, due_date=d, amount=a)
                                      for n, d, a in items])


@transaction.atomic
def set_custom_schedule(contract: Contract, rows: list[dict], by: User) -> Contract:
    """Grafikni qo'lda tuzish (notekis to'lovlar). Faqat loyiha holatida; jami summaga teng bo'lishi shart."""
    require_seller(by)
    contract = Contract.objects.select_for_update().get(pk=contract.pk)
    if contract.status != ContractStatus.DRAFT:
        raise ValidationError({"status": "Imzolangan shartnoma grafigi o'zgarmaydi."})
    if not rows:
        raise ValidationError({"schedule": "Grafik bo'sh."})
    rows = sorted(rows, key=lambda r: r["due_date"])
    total = sum((Decimal(r["amount"]) for r in rows), Decimal(0))
    if total != contract.price:
        raise ValidationError({"schedule": f"Grafik jami {money(total)}, shartnoma summasi {money(contract.price)}."})
    if any(Decimal(r["amount"]) <= 0 for r in rows):
        raise ValidationError({"schedule": "Har qator summasi 0 dan katta bo'lsin."})
    if rows[0]["due_date"] < contract.contract_date:
        raise ValidationError({"schedule": "To'lov sanasi shartnoma sanasidan oldin bo'lmasin."})
    _save_schedule(contract, [(i, r["due_date"], Decimal(r["amount"])) for i, r in enumerate(rows)])
    contract.down_payment = Decimal(rows[0]["amount"]) if rows[0]["due_date"] == contract.contract_date else 0
    contract.months = sum(1 for r in rows if r["due_date"] > contract.contract_date)
    contract.first_due_date = next((r["due_date"] for r in rows if r["due_date"] > contract.contract_date), None)
    contract.save()
    return contract


# ---------- shartnoma ----------

def next_number(year: int) -> str:
    seq, _ = ContractSequence.objects.select_for_update().get_or_create(year=year)
    seq.last += 1
    seq.save(update_fields=["last"])
    return f"{year}-{seq.last:04d}"


@transaction.atomic
def create_contract(sale: Sale, by: User, *, down_payment: Decimal, months: int, contract_date: date | None = None,
                    first_due_date: date | None = None, template: ContractTemplate | None = None,
                    **client) -> Contract:
    require_seller(by)
    sale = Sale.objects.select_for_update().select_related("lead__contact").get(pk=sale.pk)
    if not visible_leads(by).filter(pk=sale.lead_id).exists():
        raise PermissionDenied("Bu sotuv sizning mijozingizga tegishli emas.")
    if sale.status != DealStatus.ACTIVE:
        raise ValidationError({"sale": "Faqat faol sotuvga shartnoma tuziladi."})
    if Contract.objects.filter(sale=sale).exists():
        raise ValidationError({"sale": "Bu sotuvga shartnoma allaqachon tuzilgan."})
    if template is not None and not template.is_active:
        raise ValidationError({"template": "Shablon o'chirilgan."})
    contract_date = contract_date or timezone.localdate()
    items = build_schedule(sale.price, down_payment, months, contract_date, first_due_date)
    client_name = (client.get("client_name") or sale.lead.contact.full_name or "").strip()
    if not client_name:
        raise ValidationError({"client_name": "Mijoz F.I.Sh. kerak."})
    contract = Contract.objects.create(
        number=next_number(contract_date.year), sale=sale, lead=sale.lead, contract_date=contract_date,
        price=sale.price, currency=sale.currency, down_payment=down_payment, months=months,
        first_due_date=next((d for n, d, _ in items if n > 0), None), client_name=client_name,
        client_passport=client.get("client_passport", ""),
        client_passport_issued=client.get("client_passport_issued", ""),
        client_birth_date=client.get("client_birth_date"), client_address=client.get("client_address", ""),
        template=template, note=client.get("note", ""), created_by=by,
    )
    _save_schedule(contract, items)
    log_event(contract.lead, EventKind.CONTRACT_CREATED, by, contract_id=contract.id, number=contract.number,
              price=money(contract.price), currency=contract.currency)
    return contract


@transaction.atomic
def update_contract(contract: Contract, by: User, data: dict) -> Contract:
    """Loyiha holatida: mijoz ma'lumoti va to'lov shartlari (grafik qaytadan tuziladi)."""
    require_seller(by)
    contract = Contract.objects.select_for_update().get(pk=contract.pk)
    terms = {"down_payment", "months", "contract_date", "first_due_date"}
    if contract.status != ContractStatus.DRAFT and set(data) - {"note"}:
        raise ValidationError({"status": "Imzolangan shartnomada faqat izoh o'zgaradi."})
    for field, value in data.items():
        setattr(contract, field, value)
    if terms & set(data):
        items = build_schedule(contract.price, contract.down_payment, contract.months, contract.contract_date,
                               contract.first_due_date)
        _save_schedule(contract, items)
        contract.first_due_date = next((d for n, d, _ in items if n > 0), None)
    contract.save()
    return contract


@transaction.atomic
def sign_contract(contract: Contract, by: User) -> Contract:
    require_seller(by)
    contract = Contract.objects.select_for_update().get(pk=contract.pk)
    if contract.status != ContractStatus.DRAFT:
        raise ValidationError({"status": "Faqat loyiha holatidagi shartnoma imzolanadi."})
    if contract.sale.status != DealStatus.ACTIVE:
        raise ValidationError({"sale": "Sotuv bekor qilingan."})
    contract.status, contract.signed_at, contract.signed_by = ContractStatus.SIGNED, timezone.now(), by
    contract.save()
    log_event(contract.lead, EventKind.CONTRACT_SIGNED, by, contract_id=contract.id, number=contract.number)
    return contract


@transaction.atomic
def delete_draft(contract: Contract, by: User) -> None:
    require_seller(by)
    contract = Contract.objects.select_for_update().get(pk=contract.pk)
    if contract.status != ContractStatus.DRAFT or contract.payments.exists():
        raise ValidationError({"status": "Faqat to'lovsiz loyiha o'chiriladi."})
    contract.delete()


def cancel_for_sale(sale_id: int, by: User | None, reason: str) -> Contract | None:
    contract = Contract.objects.select_for_update().filter(sale_id=sale_id).exclude(
        status=ContractStatus.CANCELLED).first()
    if contract is None:
        return None
    contract.status, contract.cancelled_at = ContractStatus.CANCELLED, timezone.now()
    contract.cancel_reason = (reason or "Sotuv bekor qilindi")[:300]
    contract.save()
    log_event(contract.lead, EventKind.CONTRACT_CANCELLED, by, contract_id=contract.id, number=contract.number,
              reason=contract.cancel_reason)
    return contract


def on_event(event: LeadEvent) -> None:
    """crm hook: realty sotuvni bekor qilsa (ROP tasdiqlagan) — shartnoma ham bekor."""
    if event.kind == EventKind.SALE_CANCELLED and event.data.get("id"):
        cancel_for_sale(event.data["id"], event.actor, event.data.get("reason", ""))


# ---------- hujjat ----------

def template_values(contract: Contract) -> dict:
    sale = contract.sale
    apt = sale.apartment  # mahsulot sotuvida None — kvartira o'rinlari bo'sh qoladi
    phone = contract.lead.contact.phones.filter(is_primary=True).values_list("phone", flat=True).first() or ""
    fmt = lambda d: d.strftime("%d.%m.%Y") if d else ""  # noqa: E731
    schedule = "\n".join(
        (f"{i.number}-oy: " if i.number else "Boshlang'ich to'lov: ")
        + f"{fmt(i.due_date)} — {money(i.amount)} {contract.currency}"
        for i in contract.schedule.order_by("due_date", "number"))
    monthly = contract.schedule.filter(number=1).values_list("amount", flat=True).first()
    return {
        "contract_number": contract.number, "contract_date": fmt(contract.contract_date),
        "client_name": contract.client_name, "client_phone": phone,
        "client_passport": contract.client_passport, "client_passport_issued": contract.client_passport_issued,
        "client_birth_date": fmt(contract.client_birth_date), "client_address": contract.client_address,
        "product": sale.product.name if sale.product_id else "",
        "project": apt.building.project.name if apt else "", "building": apt.building.name if apt else "",
        "entrance": apt.entrance.number if apt and apt.entrance_id else "", "floor": apt.floor if apt else "",
        "apartment_number": apt.number if apt else "", "rooms": apt.rooms if apt else "",
        "area": apt.area if apt else "", "price_per_m2": money(apt.price_per_m2) if apt else "",
        "list_price": money(sale.list_price),
        "price": money(contract.price), "currency": contract.currency,
        "discount_percent": money(sale.discount_percent), "down_payment": money(contract.down_payment),
        "months": contract.months, "monthly_payment": money(monthly) if monthly is not None else "",
        "schedule": schedule,
    }


PLACEHOLDER_HELP = {
    "contract_number": "Shartnoma raqami", "contract_date": "Shartnoma sanasi", "client_name": "Mijoz F.I.Sh.",
    "client_phone": "Mijoz telefoni", "client_passport": "Pasport seriya/raqam",
    "client_passport_issued": "Pasport kim/qachon bergan", "client_birth_date": "Tug'ilgan sana",
    "client_address": "Manzil", "product": "Mahsulot / xizmat (kurs)",
    "project": "Loyiha", "building": "Blok", "entrance": "Podyezd", "floor": "Qavat",
    "apartment_number": "Xonadon raqami", "rooms": "Xonalar", "area": "Maydon (m²)", "price_per_m2": "1 m² narxi",
    "list_price": "Prays narxi", "price": "Shartnoma summasi", "currency": "Valyuta",
    "discount_percent": "Chegirma %", "down_payment": "Boshlang'ich to'lov", "months": "Oylar soni",
    "monthly_payment": "Oylik to'lov", "schedule": "To'lov grafigi (har qator alohida)",
}


def pick_template(contract: Contract) -> ContractTemplate | None:
    if contract.template_id:
        return contract.template
    apt = contract.sale.apartment
    qs = ContractTemplate.objects.filter(is_active=True)
    if apt is not None:
        found = qs.filter(project_id=apt.building.project_id).first()
        if found is not None:
            return found
    return qs.filter(project__isnull=True).first()


@transaction.atomic
def generate_document(contract: Contract, by: User) -> Contract:
    require_seller(by)
    template = pick_template(contract)
    if template is not None:
        with template.file.open("rb") as f:
            source = f.read()
    else:
        source = docx.default_template(with_apartment=contract.sale.apartment_id is not None)
    try:
        data = docx.render(source, template_values(contract))
    except docx.TemplateError as exc:
        raise ValidationError({"template": str(exc)}) from exc
    if contract.document:
        contract.document.delete(save=False)
    contract.document.save(f"shartnoma-{contract.number}.docx", ContentFile(data), save=False)
    contract.document_generated_at = timezone.now()
    contract.save(update_fields=["document", "document_generated_at", "updated_at"])
    return contract


def validate_template_file(f) -> set[str]:
    if not f.name.lower().endswith(".docx"):
        raise ValidationError({"file": "Word (.docx) fayl yuklang."})
    data = f.read()
    f.seek(0)
    try:
        docx.render(data, {})
        found = docx.placeholders_in(data)
    except docx.TemplateError as exc:
        raise ValidationError({"file": str(exc)}) from exc
    unknown = found - set(PLACEHOLDER_HELP)
    if unknown:
        raise ValidationError({"file": f"Noma'lum belgilar: {', '.join(sorted(unknown))}"})
    return found


# ---------- to'lovlar ----------

def validate_receipt(f) -> None:
    if f.size > RECEIPT_MAX_MB * 1024 * 1024:
        raise ValidationError({"receipt": f"{RECEIPT_MAX_MB} MB dan katta bo'lmasin."})
    head = f.read(8)
    f.seek(0)
    if not any(head.startswith(sig) for sig in RECEIPT_SIGNATURES):
        raise ValidationError({"receipt": "Chek PDF, JPG yoki PNG bo'lsin."})


def totals(contract: Contract) -> dict:
    """Shartnoma valyutasida: tasdiqlangan, kutilayotgan, qolgan, muddati o'tgan qarz, keyingi to'lov."""
    sums = {r["status"]: r["s"] for r in contract.payments.values("status").annotate(s=Sum("amount"))}
    paid = sums.get(PaymentStatus.APPROVED) or Decimal(0)
    pending = sums.get(PaymentStatus.PENDING) or Decimal(0)
    today = timezone.localdate()
    items = list(contract.schedule.all())
    overdue = sum((i.remaining for i in items if i.due_date < today and i.remaining > 0), Decimal(0))
    nxt = next((i for i in sorted(items, key=lambda i: (i.due_date, i.number)) if i.remaining > 0), None)
    return {"paid": money(paid), "pending": money(pending), "remaining": money(contract.price - paid),
            "overdue": money(overdue), "next_due_date": nxt.due_date if nxt else None,
            "next_due_amount": money(nxt.remaining) if nxt else None}


def recalc_schedule(contract: Contract) -> None:
    """Tasdiqlangan to'lovlar jami grafik qatorlariga muddat tartibida taqsimlanadi."""
    left = contract.payments.filter(status=PaymentStatus.APPROVED).aggregate(s=Sum("amount"))["s"] or Decimal(0)
    items = list(contract.schedule.order_by("due_date", "number"))
    for item in items:
        item.paid_amount = min(item.amount, left)
        left -= item.paid_amount
    ScheduleItem.objects.bulk_update(items, ["paid_amount"])


def _maybe_complete(contract: Contract, by: User | None) -> None:
    paid = contract.payments.filter(status=PaymentStatus.APPROVED).aggregate(s=Sum("amount"))["s"] or 0
    if contract.status == ContractStatus.SIGNED and paid >= contract.price:
        contract.status, contract.completed_at = ContractStatus.COMPLETED, timezone.now()
        contract.save(update_fields=["status", "completed_at", "updated_at"])
        log_event(contract.lead, EventKind.CONTRACT_COMPLETED, by, contract_id=contract.id, number=contract.number)


@transaction.atomic
def add_payment(contract: Contract, by: User, *, amount: Decimal, paid_at: date, method: str, receipt=None,
                exchange_rate: Decimal | None = None, note: str = "") -> Payment:
    require_seller(by)
    contract = Contract.objects.select_for_update().get(pk=contract.pk)
    if not visible_leads(by).filter(pk=contract.lead_id).exists():
        raise PermissionDenied("Bu shartnoma sizning mijozingizga tegishli emas.")
    if contract.status != ContractStatus.SIGNED:
        raise ValidationError({"contract": "To'lov faqat imzolangan (yakunlanmagan) shartnomaga kiritiladi."})
    amount = Decimal(amount)
    if amount <= 0:
        raise ValidationError({"amount": "Summa 0 dan katta bo'lsin."})
    if paid_at > timezone.localdate():
        raise ValidationError({"paid_at": "Kelajakdagi sana bo'lmaydi."})
    taken = contract.payments.exclude(status=PaymentStatus.REJECTED).aggregate(s=Sum("amount"))["s"] or 0
    if taken + amount > contract.price:
        raise ValidationError({"amount": f"Ortiqcha to'lov: qolgan summa {money(contract.price - taken)} "
                                         f"{contract.currency} (tasdiq kutayotganlar bilan)."})
    if receipt is not None:
        validate_receipt(receipt)
    elif by.role != Role.ROP:
        raise ValidationError({"receipt": "Chek faylini yuklang."})
    payment = Payment(contract=contract, amount=amount, currency=contract.currency, paid_at=paid_at, method=method,
                      exchange_rate=exchange_rate, note=note.strip(), created_by=by)
    if receipt is not None:
        payment.receipt.save(receipt.name.rsplit("/", 1)[-1][-80:], receipt, save=False)
    payment.save()
    log_event(contract.lead, EventKind.PAYMENT_ADDED, by, payment_id=payment.id, contract_id=contract.id,
              amount=money(amount), currency=contract.currency, paid_at=paid_at.isoformat())
    if by.role == Role.ROP:
        return approve_payment(payment, by)
    notify_rops(NotificationKind.PAYMENT_PENDING, f"To'lov tasdiqni kutmoqda: {lead_title(contract.lead)}",
                f"{money(amount)} {contract.currency}, shartnoma {contract.number}", lead=contract.lead)
    return payment


@transaction.atomic
def approve_payment(payment: Payment, by: User) -> Payment:
    if by.role != Role.ROP:
        raise PermissionDenied("To'lovni faqat ROP tasdiqlaydi.")
    payment = Payment.objects.select_for_update().select_related("contract").get(pk=payment.pk)
    if payment.status != PaymentStatus.PENDING:
        raise ValidationError({"status": "To'lov tasdiq kutmayapti."})
    contract = Contract.objects.select_for_update().get(pk=payment.contract_id)
    if contract.status != ContractStatus.SIGNED:
        raise ValidationError({"contract": "Shartnoma faol emas."})
    payment.status, payment.reviewed_by, payment.reviewed_at = PaymentStatus.APPROVED, by, timezone.now()
    payment.save()
    recalc_schedule(contract)
    log_event(contract.lead, EventKind.PAYMENT_APPROVED, by, payment_id=payment.id, contract_id=contract.id,
              amount=money(payment.amount), currency=payment.currency)
    if payment.created_by and payment.created_by != by:
        notify(payment.created_by, NotificationKind.PAYMENT_REVIEWED, f"To'lov tasdiqlandi: {money(payment.amount)} "
               f"{payment.currency}", f"Shartnoma {contract.number}", lead=contract.lead)
    _maybe_complete(contract, by)
    return payment


@transaction.atomic
def reject_payment(payment: Payment, by: User, reason: str) -> Payment:
    if by.role != Role.ROP:
        raise PermissionDenied("Faqat ROP.")
    payment = Payment.objects.select_for_update().select_related("contract").get(pk=payment.pk)
    if payment.status != PaymentStatus.PENDING:
        raise ValidationError({"status": "To'lov tasdiq kutmayapti."})
    reason = (reason or "").strip()
    if not reason:
        raise ValidationError({"reason": "Sababni yozing."})
    payment.status, payment.reviewed_by, payment.reviewed_at = PaymentStatus.REJECTED, by, timezone.now()
    payment.reject_reason = reason[:300]
    payment.save()
    log_event(payment.contract.lead, EventKind.PAYMENT_REJECTED, by, payment_id=payment.id, reason=reason)
    if payment.created_by and payment.created_by != by:
        notify(payment.created_by, NotificationKind.PAYMENT_REVIEWED, f"To'lov rad etildi: {money(payment.amount)} "
               f"{payment.currency}", f"Sabab: {reason}", lead=payment.contract.lead)
    return payment


# ---------- eslatmalar (Celery beat) ----------

def _payment_owner(contract: Contract) -> User | None:
    lead = contract.lead
    for user in (lead.office_manager, contract.created_by):
        if user is not None and user.is_active and user.role in (Role.OFFICE_MANAGER, Role.ROP):
            return user
    return None


def open_items() -> QuerySet[ScheduleItem]:
    return (ScheduleItem.objects.filter(contract__status=ContractStatus.SIGNED, paid_amount__lt=F("amount"))
            .select_related("contract__lead__contact", "contract__lead__office_manager", "contract__created_by"))


def remind_upcoming_payments(today: date | None = None) -> int:
    """TZ 6: to'lovdan N kun oldin eslatma. Mijozga SMS keyingi bosqichda (SMS integratsiyasi);
    hozircha mas'ul ofis menejeriga xabar va lid lentasiga yoziladi."""
    today = today or timezone.localdate()
    days = CompanySettings.get().payment_reminder_days
    count = 0
    for item in open_items().filter(due_date__gte=today, due_date__lte=today + timedelta(days=days),
                                         reminded_at__isnull=True):
        c = item.contract
        owner = _payment_owner(c)
        text = f"{item.due_date:%d.%m.%Y} — {money(item.remaining)} {c.currency}, shartnoma {c.number}"
        if owner is not None:
            notify(owner, NotificationKind.PAYMENT_DUE, f"To'lov yaqin: {lead_title(c.lead)}", text, lead=c.lead)
        ScheduleItem.objects.filter(pk=item.pk).update(reminded_at=timezone.now())
        count += 1
    return count


def handle_overdue_payments(today: date | None = None) -> int:
    """Muddati o'tgan to'lov: ofis menejeriga 'To'lov eslatmasi' vazifasi (har qatorga bir marta)."""
    today = today or timezone.localdate()
    task_type = TaskType.objects.filter(is_active=True, name__iexact="To'lov eslatmasi").first()
    count = 0
    for item in open_items().filter(due_date__lt=today, overdue_task_at__isnull=True):
        c = item.contract
        owner = _payment_owner(c)
        text = (f"To'lov kechikdi: {item.due_date:%d.%m.%Y}, {money(item.remaining)} {c.currency} "
                f"(shartnoma {c.number}). Mijoz bilan bog'laning.")
        if owner is not None:
            task = Task.objects.create(lead=c.lead, task_type=task_type, responsible=owner, text=text,
                                       due_at=timezone.now() + timedelta(hours=2))
            log_event(c.lead, EventKind.TASK_CREATED, None, task_id=task.id, text=text, auto=True,
                      due_at=task.due_at.isoformat(), responsible={"id": owner.id, "name": str(owner)})
            notify(owner, NotificationKind.PAYMENT_OVERDUE, f"To'lov kechikdi: {lead_title(c.lead)}", text,
                   lead=c.lead)
        else:
            notify_rops(NotificationKind.PAYMENT_OVERDUE, f"To'lov kechikdi: {lead_title(c.lead)}", text,
                        lead=c.lead)
        ScheduleItem.objects.filter(pk=item.pk).update(overdue_task_at=timezone.now())
        count += 1
    return count
