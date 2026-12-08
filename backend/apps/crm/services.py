"""Lid biznes qoidalari. View'lar faqat shu funksiyalarni chaqiradi."""
import re
from datetime import timedelta

from django.db import transaction
from django.db.models import Case, CharField, F, Q, QuerySet, Value, When
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Role, User
from apps.configurator.models import CompanySettings, Pipeline, ReferenceKind, Stage, StageKind
from apps.configurator.services import missing_required_fields, validate_custom_data

from .models import Contact, ContactPhone, Lead, StageHistory

LOSS_REASON_KINDS = {ReferenceKind.REFUSE_REASON, ReferenceKind.UNQUALIFIED_REASON,
                     ReferenceKind.NO_BUY_REASON, ReferenceKind.OBJECTION}


# ---------- telefon ----------

def normalize_phone(raw: str) -> str:
    """'90 123-45-67', '+998 (90) 123 45 67', '998901234567' -> '+998901234567'.
    Chet el raqami '+' bilan 10–15 raqam bo'lsa qabul qilinadi."""
    raw = (raw or "").strip()
    digits = re.sub(r"\D", "", raw)
    if len(digits) == 9:
        digits = "998" + digits
    if len(digits) == 12 and digits.startswith("998"):
        return "+" + digits
    if raw.startswith("+") and 10 <= len(digits) <= 15 and not digits.startswith("998"):
        return "+" + digits
    raise ValidationError({"phone": "Telefon raqami noto'g'ri. Masalan: +998 90 123 45 67"})


def find_lead_by_phone(phone: str) -> Lead | None:
    cp = ContactPhone.objects.filter(phone=phone).select_related("contact").first()
    if cp is None:
        return None
    return cp.contact.leads.order_by("-created_at").first()


# ---------- ko'rinish va holat ----------

def visible_leads(user: User) -> QuerySet[Lead]:
    """TZ 8 xavfsizlik: operator va ofis menejeri faqat o'ziga biriktirilganini ko'radi."""
    qs = Lead.objects.all()
    if user.role == Role.ROP:
        return qs
    if user.role == Role.OPERATOR:
        return qs.filter(responsible=user)
    if user.role == Role.OFFICE_MANAGER:
        return qs.filter(office_manager=user)
    return qs.none()


class LeadState:
    NEW = "new"
    IN_WORK = "in_work"
    STALE = "stale"
    RETURNED = "returned"
    CLOSED = "closed"
    CHOICES = [(NEW, "Yangi"), (IN_WORK, "Ishda"), (STALE, "Eski"), (RETURNED, "Qaytgan"), (CLOSED, "Yopilgan")]


def annotate_state(qs: QuerySet[Lead]) -> QuerySet[Lead]:
    """TZ 3.5 lid holati. 'Ishda' hozircha = harakat bor va eski emas;
    activity moduli qo'shilganda 'ochiq vazifasi bor' sharti qo'shiladi."""
    stale_before = timezone.now() - timedelta(days=CompanySettings.get().stale_lead_days)
    return qs.annotate(state=Case(
        When(closed_at__isnull=False, then=Value(LeadState.CLOSED)),
        When(Q(returned_at__isnull=False) & (Q(last_activity_at__isnull=True) |
                                             Q(last_activity_at__lt=F("returned_at"))),
             then=Value(LeadState.RETURNED)),
        When(last_activity_at__isnull=True, created_at__lt=stale_before, then=Value(LeadState.STALE)),
        When(last_activity_at__isnull=True, then=Value(LeadState.NEW)),
        When(last_activity_at__lt=stale_before, then=Value(LeadState.STALE)),
        default=Value(LeadState.IN_WORK),
        output_field=CharField(),
    ))


# ---------- voronka ----------

def default_pipeline() -> Pipeline:
    p = Pipeline.objects.filter(is_active=True).order_by("order", "id").first()
    if p is None:
        raise ValidationError({"pipeline": "Faol voronka yo'q. Avval sozlamalarda voronka yarating."})
    return p


def first_stage(pipeline: Pipeline) -> Stage:
    s = pipeline.stages.filter(is_active=True, kind=StageKind.OPEN).order_by("order", "id").first()
    if s is None:
        raise ValidationError({"pipeline": "Voronkada faol ochiq etap yo'q."})
    return s


def check_reference(item, kinds, field: str):
    if item is not None and (item.kind not in kinds or not item.is_active):
        raise ValidationError({field: "Bu ro'yxat varianti mos emas yoki o'chirilgan."})


# ---------- yangi lid ----------

@transaction.atomic
def intake_lead(*, phone: str, name: str = "", source=None, pipeline: Pipeline | None = None,
                responsible: User | None = None, office_manager: User | None = None,
                campaign: str = "", utm: dict | None = None, custom_data: dict | None = None,
                created_by: User | None = None, role: str = Role.ROP) -> tuple[Lead, bool]:
    """Lid yaratadi. Raqam bazada bo'lsa yangi karta ochilmaydi — eski lidga qo'shiladi (TZ 3.5):
    'Qaytgan' belgisi qo'yiladi, yo'qotilgan bo'lsa voronka boshiga qaytadi.
    Qaytaradi: (lid, yangi_yaratildimi)."""
    phone = normalize_phone(phone)
    check_reference(source, {ReferenceKind.SOURCE}, "source")

    existing = (Lead.objects.select_for_update()
                .filter(contact__phones__phone=phone).order_by("-created_at").first())
    if existing is not None:
        now = timezone.now()
        existing.returned_at = now
        existing.repeat_count += 1
        fields = ["returned_at", "repeat_count", "updated_at"]
        if existing.stage.kind == StageKind.LOST:
            target = first_stage(existing.pipeline)
            _record_stage_change(existing, target, created_by, note="Qayta tushdi")
            existing.stage, existing.closed_at, existing.stage_changed_at = target, None, now
            existing.loss_reason, existing.loss_comment = None, ""
            fields += ["stage", "closed_at", "stage_changed_at", "loss_reason", "loss_comment"]
        if existing.responsible_id and not existing.responsible.is_active:
            existing.responsible = None
            fields.append("responsible")
        existing.save(update_fields=fields)
        return existing, False

    pipeline = pipeline or default_pipeline()
    if not pipeline.is_active:
        raise ValidationError({"pipeline": "Voronka o'chirilgan."})
    stage = first_stage(pipeline)
    contact = Contact.objects.create(full_name=name.strip(), created_by=created_by)
    ContactPhone.objects.create(contact=contact, phone=phone, is_primary=True)
    lead = Lead.objects.create(
        contact=contact, pipeline=pipeline, stage=stage, responsible=responsible, office_manager=office_manager,
        source=source, campaign=campaign, utm=utm or {}, created_by=created_by,
        custom_data=validate_custom_data(custom_data or {}, role=role),
    )
    StageHistory.objects.create(lead=lead, to_stage=stage, changed_by=created_by, note="Lid yaratildi")
    return lead, True


# ---------- etapga o'tish ----------

def _check_quality(lead: Lead) -> str | None:
    return None if lead.quality else "Sifatli yoki sifatsiz belgisini qo'ying."


def _check_loss_reason(lead: Lead) -> str | None:
    return None if lead.loss_reason_id else "Yo'qotish sababini tanlang."


def _check_meeting(lead: Lead) -> str | None:
    # Vaqtinchalik: meetings moduli qo'shilganda haqiqiy uchrashuv (kun, soat) tekshiriladi.
    return None if lead.office_manager_id else "Ofis menejerini tanlang."


# Kalit — StageRequirement kodi. activity moduli "task" va "note" ni shu yerga qo'shadi.
REQUIREMENT_CHECKERS = {
    "quality": _check_quality,
    "loss_reason": _check_loss_reason,
    "meeting": _check_meeting,
}


def _record_stage_change(lead: Lead, to_stage: Stage, by: User | None, note: str = "") -> None:
    seconds = int((timezone.now() - lead.stage_changed_at).total_seconds()) if lead.stage_changed_at else None
    StageHistory.objects.create(lead=lead, from_stage=lead.stage, to_stage=to_stage, changed_by=by,
                                seconds_in_previous=seconds, note=note)


@transaction.atomic
def move_lead(lead: Lead, to_stage: Stage, by: User, updates: dict | None = None) -> Lead:
    """Lidni etapga o'tkazadi. `updates` — shu so'rovda to'ldirilayotgan maydonlar
    (kanbanda sudrab tashlaganda ochiladigan kichik oyna). Majburiy narsa yetishmasa — 400,
    hech narsa saqlanmaydi."""
    lead = Lead.objects.select_for_update().get(pk=lead.pk)
    if to_stage.pipeline_id != lead.pipeline_id or not to_stage.is_active:
        raise ValidationError({"stage": "Etap shu voronkadagi faol etap bo'lishi kerak."})
    if to_stage.id == lead.stage_id:
        raise ValidationError({"stage": "Lid allaqachon shu etapda."})

    apply_updates(lead, updates or {}, by)

    errors = {}
    missing = missing_required_fields(to_stage, lead.custom_data)
    if missing:
        errors["custom_data"] = {m["code"]: f"{m['name']} majburiy." for m in missing}
    for req in to_stage.requirements:
        checker = REQUIREMENT_CHECKERS.get(req)
        msg = checker(lead) if checker else None
        if msg:
            errors[req] = msg
    if errors:
        raise ValidationError({"detail": "Etapga o'tish uchun majburiy ma'lumotlar to'ldirilmagan.", **errors})

    _record_stage_change(lead, to_stage, by)
    lead.stage = to_stage
    lead.stage_changed_at = timezone.now()
    lead.closed_at = timezone.now() if to_stage.kind != StageKind.OPEN else None
    lead.last_activity_at = timezone.now()
    lead.save()
    return lead


EDITABLE_FIELDS = {"amount", "currency", "quality", "loss_reason", "loss_comment", "campaign", "source",
                   "responsible", "office_manager"}
ROP_ONLY_FIELDS = {"responsible"}


def apply_updates(lead: Lead, updates: dict, by: User) -> None:
    """Lid maydonlarini yangilaydi (saqlamaydi). Mas'ulni faqat ROP almashtiradi.
    Ofis menejerini operator ham tanlaydi (uchrashuv belgilash), boshqasi — faqat ROP."""
    unknown = set(updates) - EDITABLE_FIELDS - {"custom_data", "tags", "name"}
    if unknown:
        raise ValidationError({f: "Bu maydonni bu yerda o'zgartirib bo'lmaydi." for f in unknown})
    if by.role != Role.ROP:
        if ROP_ONLY_FIELDS & set(updates):
            raise PermissionDenied("Mas'ulni faqat ROP almashtiradi.")
        if "office_manager" in updates and by.role == Role.OFFICE_MANAGER:
            raise PermissionDenied("Ofis menejerini faqat operator yoki ROP belgilaydi.")
    if "source" in updates:
        check_reference(updates["source"], {ReferenceKind.SOURCE}, "source")
    if "loss_reason" in updates:
        check_reference(updates["loss_reason"], LOSS_REASON_KINDS, "loss_reason")
    for role_field, role in (("responsible", Role.OPERATOR), ("office_manager", Role.OFFICE_MANAGER)):
        user = updates.get(role_field)
        if user is not None and (user.role != role or not user.is_active):
            raise ValidationError({role_field: "Bu xodim mos rolda emas yoki o'chirilgan."})

    for field in EDITABLE_FIELDS & set(updates):
        setattr(lead, field, updates[field])
    if "custom_data" in updates:
        lead.custom_data = validate_custom_data(updates["custom_data"], role=by.role, current=lead.custom_data)
    if "name" in updates:
        lead.contact.full_name = (updates["name"] or "").strip()
        lead.contact.save(update_fields=["full_name", "updated_at"])
    if "tags" in updates:
        lead.save()
        lead.tags.set(updates["tags"])


@transaction.atomic
def update_lead(lead: Lead, updates: dict, by: User) -> Lead:
    lead = Lead.objects.select_for_update().get(pk=lead.pk)
    apply_updates(lead, updates, by)
    lead.save()
    return lead


# ---------- ommaviy amallar ----------

@transaction.atomic
def reassign_leads(qs: QuerySet[Lead], to_user: User, by: User, *, as_office: bool = False) -> int:
    field = "office_manager" if as_office else "responsible"
    role = Role.OFFICE_MANAGER if as_office else Role.OPERATOR
    if by.role != Role.ROP:
        raise PermissionDenied("Mas'ulni faqat ROP almashtiradi.")
    if to_user.role != role or not to_user.is_active:
        raise ValidationError({"to_user": "Bu xodim mos rolda emas yoki o'chirilgan."})
    return qs.update(**{field: to_user, "updated_at": timezone.now()})


@transaction.atomic
def move_leads_out_of_stage(stage: Stage, move_to: Stage, by: User | None = None) -> int:
    """Etap o'chirilganda undagi lidlar boshqa etapga ko'chadi, tarix yoziladi (TZ 3.6)."""
    leads = list(Lead.objects.select_for_update().filter(stage=stage))
    now = timezone.now()
    StageHistory.objects.bulk_create([
        StageHistory(lead=lead, from_stage=stage, to_stage=move_to, changed_by=by,
                     seconds_in_previous=int((now - lead.stage_changed_at).total_seconds()),
                     note="Etap o'chirildi")
        for lead in leads
    ])
    closed_at = None if move_to.kind == StageKind.OPEN else now
    return Lead.objects.filter(id__in=[lead.id for lead in leads]).update(
        stage=move_to, stage_changed_at=now, closed_at=closed_at, updated_at=now)
