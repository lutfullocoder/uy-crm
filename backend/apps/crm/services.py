"""Lid biznes qoidalari. View'lar faqat shu funksiyalarni chaqiradi."""
import re
from datetime import timedelta

from django.db import transaction
from django.db.models import Case, CharField, Exists, F, Min, OuterRef, Q, QuerySet, Value, When
from django.utils import timezone
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError

from apps.accounts.models import Role, User
from apps.configurator.models import CompanySettings, Pipeline, ReferenceKind, Stage, StageKind
from apps.configurator.services import missing_required_fields, readonly_field_codes, validate_custom_data

from .models import Contact, ContactPhone, EventKind, Lead, LeadEvent, StageHistory

LOSS_REASON_KINDS = {ReferenceKind.REFUSE_REASON, ReferenceKind.UNQUALIFIED_REASON,
                     ReferenceKind.NO_BUY_REASON, ReferenceKind.OBJECTION}


# ---------- voqealar ----------

# Boshqa modullar AppConfig.ready() da qo'shadi (automation: xabarlar, taqsimlash).
EVENT_HOOKS: list = []   # fn(event)
INTAKE_HOOKS: list = []  # fn(lead, created, by) — lid tushgandan keyin (taqsimlash)


def log_event(lead: Lead, kind: str, actor: User | None = None, **data) -> LeadEvent:
    event = LeadEvent.objects.create(lead=lead, kind=kind, actor=actor, data=data)
    for hook in EVENT_HOOKS:
        hook(event)
    return event


def touch(lead: Lead) -> None:
    """Lidda harakat bo'ldi (izoh, vazifa, qo'ng'iroq) — 'Eski' hisoblagichi qaytadan boshlanadi."""
    now = timezone.now()
    Lead.objects.filter(pk=lead.pk).update(last_activity_at=now)
    lead.last_activity_at = now


def _user_ref(user) -> dict | None:
    return {"id": user.id, "name": str(user)} if user else None


def _ref(obj) -> dict | None:
    return {"id": obj.id, "name": str(getattr(obj, "name", obj))} if obj else None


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


PHONE_MAX_LENGTH = 64


def clean_phone(raw) -> str:
    """Lid qabul qilishda format talab qilinmaydi: tanilgan raqam `+998...` ko'rinishiga keltiriladi,
    tanilmagani (chala raqam, matn) bo'sh joylari tekislanib, kiritilgandek saqlanadi. Bo'sh bo'lmasin."""
    try:
        return normalize_phone(str(raw or ""))
    except ValidationError:
        text = " ".join(str(raw or "").split())[:PHONE_MAX_LENGTH]
        if not text:
            raise ValidationError({"phone": "Telefon kiritilmagan."}) from None
        return text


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
    """TZ 3.5 lid holati + vazifa ma'lumoti:
    Yangi — hali harakat yo'q; Ishda — ochiq vazifasi bor yoki yaqinda harakat bo'lgan;
    Eski — N kun harakat yo'q va ochiq vazifa ham yo'q; Qaytgan — raqam qayta tushgan, hali ishlanmagan."""
    from apps.activity.models import Task  # aylana importdan qochish

    stale_before = timezone.now() - timedelta(days=CompanySettings.get().stale_lead_days)
    open_tasks = Task.objects.filter(lead=OuterRef("pk"), completed_at__isnull=True)
    qs = qs.annotate(
        has_open_task=Exists(open_tasks),
        next_task_due=open_tasks.order_by().values("lead").annotate(m=Min("due_at")).values("m")[:1],
        has_future_task=Exists(open_tasks.filter(due_at__gte=timezone.now())),
    )
    return qs.annotate(state=Case(
        When(closed_at__isnull=False, then=Value(LeadState.CLOSED)),
        When(Q(returned_at__isnull=False) & (Q(last_activity_at__isnull=True) |
                                             Q(last_activity_at__lt=F("returned_at"))),
             then=Value(LeadState.RETURNED)),
        When(last_activity_at__isnull=True, then=Value(LeadState.NEW)),
        When(has_open_task=True, then=Value(LeadState.IN_WORK)),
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
                created_by: User | None = None, role: str = Role.ROP, stage: Stage | None = None,
                assignee: User | None = None) -> tuple[Lead, bool]:
    """Lid yaratadi. Raqam bazada bo'lsa yangi karta ochilmaydi — eski lidga qo'shiladi (TZ 3.5):
    'Qaytgan' belgisi qo'yiladi, yo'qotilgan bo'lsa voronka boshiga qaytadi.
    Yangi lid uchun `stage` — kirish etapi (shu voronkaning faol ochiq etapi, aks holda birinchisi),
    `assignee` — taqsimlash navbati o'rniga shu operatorga (integratsiya yo'nalishi; INTAKE_HOOKS beradi).
    Qaytaradi: (lid, yangi_yaratildimi)."""
    phone = clean_phone(phone)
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
            log_event(existing, EventKind.STAGE_CHANGED, created_by, old=_ref(existing.stage), new=_ref(target))
            existing.stage, existing.closed_at, existing.stage_changed_at = target, None, now
            existing.loss_reason, existing.loss_comment = None, ""
            fields += ["stage", "closed_at", "stage_changed_at", "loss_reason", "loss_comment"]
        if existing.responsible_id and not existing.responsible.is_active:
            existing.responsible = None
            fields.append("responsible")
        existing.save(update_fields=fields)
        log_event(existing, EventKind.LEAD_RETURNED, created_by, phone=phone, source=_ref(source),
                  campaign=campaign)
        _run_intake_hooks(existing, False, created_by)
        return existing, False

    pipeline = pipeline or default_pipeline()
    if not pipeline.is_active:
        raise ValidationError({"pipeline": "Voronka o'chirilgan."})
    if stage is None or stage.pipeline_id != pipeline.id or not stage.is_active or stage.kind != StageKind.OPEN:
        stage = first_stage(pipeline)
    contact = Contact.objects.create(full_name=name.strip(), created_by=created_by)
    ContactPhone.objects.create(contact=contact, phone=phone, is_primary=True)
    lead = Lead.objects.create(
        contact=contact, pipeline=pipeline, stage=stage, responsible=responsible, office_manager=office_manager,
        source=source, campaign=campaign, utm=utm or {}, created_by=created_by,
        custom_data=validate_custom_data(custom_data or {}, role=role),
    )
    StageHistory.objects.create(lead=lead, to_stage=stage, changed_by=created_by, note="Lid yaratildi")
    log_event(lead, EventKind.LEAD_CREATED, created_by, source=_ref(source), campaign=campaign, utm=utm or {})
    lead.preferred_assignee = assignee  # bazaga yozilmaydi: taqsimlash hook'i o'qiydi
    _run_intake_hooks(lead, True, created_by)
    return lead, True


def _run_intake_hooks(lead: Lead, created: bool, by: User | None) -> None:
    for hook in INTAKE_HOOKS:
        hook(lead, created, by)


# ---------- etapga o'tish ----------

def _check_quality(lead: Lead) -> str | None:
    return None if lead.quality else "Sifatli yoki sifatsiz belgisini qo'ying."


def _check_loss_reason(lead: Lead) -> str | None:
    return None if lead.loss_reason_id else "Yo'qotish sababini tanlang."


# Kalit — StageRequirement kodi. "task", "note" (activity) va "meeting" (meetings) shu yerga
# o'sha modullarning AppConfig.ready() ida qo'shiladi.
REQUIREMENT_CHECKERS = {
    "quality": _check_quality,
    "loss_reason": _check_loss_reason,
}

# Etapga o'tishdan oldin, tekshiruvdan avval chaqiriladi: fn(lead, extras: dict, by).
# activity moduli shu orqali o'tish oynasida yozilgan vazifa va izohni yaratadi.
PRE_MOVE_HOOKS: list = []


def _record_stage_change(lead: Lead, to_stage: Stage, by: User | None, note: str = "") -> None:
    seconds = int((timezone.now() - lead.stage_changed_at).total_seconds()) if lead.stage_changed_at else None
    StageHistory.objects.create(lead=lead, from_stage=lead.stage, to_stage=to_stage, changed_by=by,
                                seconds_in_previous=seconds, note=note)


@transaction.atomic
def change_pipeline(lead: Lead, pipeline: Pipeline, by: User) -> Lead:
    """Lidni boshqa voronkaning birinchi ochiq etapiga ko'chiradi (faqat ROP). Mas'ul va ma'lumotlar joyida qoladi,
    etap tarixida «Voronka: A → B» yoziladi. Yopilgan lid ko'chirilmaydi."""
    if by.role != Role.ROP:
        raise PermissionDenied("Lidni boshqa voronkaga faqat ROP ko'chiradi.")
    lead = Lead.objects.select_for_update().select_related("pipeline", "stage").get(pk=lead.pk)
    if not pipeline.is_active:
        raise ValidationError({"pipeline": "Voronka o'chirilgan."})
    if pipeline.id == lead.pipeline_id:
        raise ValidationError({"pipeline": "Lid allaqachon shu voronkada."})
    if lead.closed_at:
        raise ValidationError({"pipeline": "Yopilgan lidni ko'chirib bo'lmaydi — avval qayta oching."})
    to_stage = first_stage(pipeline)
    _record_stage_change(lead, to_stage, by, note=f"Voronka: {lead.pipeline.name} → {pipeline.name}")
    log_event(lead, EventKind.STAGE_CHANGED, by, old=_ref(lead.stage), new=_ref(to_stage),
              pipeline={"old": _ref(lead.pipeline), "new": _ref(pipeline)})
    lead.pipeline, lead.stage = pipeline, to_stage
    lead.stage_changed_at = lead.last_activity_at = timezone.now()
    lead.save()
    return lead


@transaction.atomic
def move_lead(lead: Lead, to_stage: Stage, by: User, updates: dict | None = None,
              extras: dict | None = None) -> Lead:
    """Lidni etapga o'tkazadi. `updates` — shu so'rovda to'ldirilayotgan maydonlar,
    `extras` — yangi vazifa / izoh (kanbanda sudrab tashlaganda ochiladigan kichik oyna).
    Majburiy narsa yetishmasa — 400 va hech narsa saqlanmaydi (tranzaksiya qaytariladi)."""
    lead = Lead.objects.select_for_update().get(pk=lead.pk)
    if lead.stage.kind != StageKind.OPEN and by.role != Role.ROP:
        # Kartochka TZ 4: yopilgan (WON / LOST) lidni qayta ochish — faqat ROP.
        raise PermissionDenied("Yopilgan lidni faqat ROP qayta ochadi.")
    if to_stage.pipeline_id != lead.pipeline_id or not to_stage.is_active:
        raise ValidationError({"stage": "Etap shu voronkadagi faol etap bo'lishi kerak."})
    if to_stage.id == lead.stage_id:
        raise ValidationError({"stage": "Lid allaqachon shu etapda."})

    apply_updates(lead, updates or {}, by)
    lead.save()
    for hook in PRE_MOVE_HOOKS:
        hook(lead, extras or {}, by)

    errors = {}
    missing = missing_required_fields(to_stage, lead.custom_data)
    if missing:
        errors["custom_data"] = {m["code"]: f"{m['name']} majburiy." for m in missing}
        readonly = readonly_field_codes(by.role)
        unseen = [m["name"] for m in missing if m["code"] in readonly]
        if unseen:
            # Xodim bu maydonlarni to'ldira olmaydi — kimga murojaat qilishni aytamiz.
            errors["detail"] = (f"Bu etapga o'tkazish uchun siz to'ldira olmaydigan maydonlar kerak "
                                f"({', '.join(unseen)}). Ofis menejeri yoki ROP o'tkazadi.")
    for req in to_stage.requirements:
        checker = REQUIREMENT_CHECKERS.get(req)
        msg = checker(lead) if checker else None
        if msg:
            errors[req] = msg
    if errors:
        raise ValidationError({"detail": "Etapga o'tish uchun majburiy ma'lumotlar to'ldirilmagan.", **errors})

    _record_stage_change(lead, to_stage, by)
    log_event(lead, EventKind.STAGE_CHANGED, by, old=_ref(lead.stage), new=_ref(to_stage))
    lead.stage = to_stage
    lead.stage_changed_at = timezone.now()
    lead.closed_at = timezone.now() if to_stage.kind != StageKind.OPEN else None
    lead.last_activity_at = timezone.now()
    lead.save()
    return lead


EDITABLE_FIELDS = {"amount", "currency", "quality", "loss_reason", "loss_comment", "campaign", "source",
                   "responsible", "office_manager"}
ROP_ONLY_FIELDS = {"responsible"}


class EditConflict(APIException):
    status_code = 409
    default_detail = "Ma'lumot boshqa xodim tomonidan yangilangan."
    default_code = "conflict"


def apply_updates(lead: Lead, updates: dict, by: User) -> None:
    """Lid maydonlarini yangilaydi (saqlamaydi). Mas'ulni faqat ROP almashtiradi.
    Ofis menejerini operator ham tanlaydi (uchrashuv belgilash), boshqasi — faqat ROP.
    `base_custom_data` — tahrir boshlangandagi qiymatlar: shu orada boshqa xodim o'zgartirgan bo'lsa 409."""
    updates = dict(updates)
    base = updates.pop("base_custom_data", None)
    if base:
        conflicts = {code: lead.custom_data.get(code) for code, old in base.items()
                     if lead.custom_data.get(code) != old}
        if conflicts:
            raise EditConflict({"detail": "Bu maydonlar siz tahrirlayotgan paytda boshqa xodim tomonidan "
                                          "yangilangan. Yangi qiymatni ko'rib, qayta saqlang.",
                                "conflicts": conflicts})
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

    for field in sorted(EDITABLE_FIELDS & set(updates)):
        old, new = getattr(lead, field), updates[field]
        if old == new:
            continue
        setattr(lead, field, new)
        if field == "responsible":
            log_event(lead, EventKind.RESPONSIBLE_CHANGED, by, old=_user_ref(old), new=_user_ref(new))
        elif field == "office_manager":
            log_event(lead, EventKind.OFFICE_MANAGER_CHANGED, by, old=_user_ref(old), new=_user_ref(new))
        elif field in ("source", "loss_reason"):
            log_event(lead, EventKind.FIELD_CHANGED, by, field=field, old=_ref(old), new=_ref(new))
        else:
            log_event(lead, EventKind.FIELD_CHANGED, by, field=field,
                      old=None if old is None else str(old), new=None if new is None else str(new))
    if "custom_data" in updates:
        before = dict(lead.custom_data)
        lead.custom_data = validate_custom_data(updates["custom_data"], role=by.role, current=lead.custom_data)
        for code in sorted(set(before) | set(lead.custom_data)):
            if before.get(code) != lead.custom_data.get(code):
                log_event(lead, EventKind.FIELD_CHANGED, by, field=f"cf:{code}",
                          old=before.get(code), new=lead.custom_data.get(code))
    if "name" in updates:
        new_name = (updates["name"] or "").strip()
        if new_name != lead.contact.full_name:
            log_event(lead, EventKind.FIELD_CHANGED, by, field="name", old=lead.contact.full_name, new=new_name)
            lead.contact.full_name = new_name
            lead.contact.save(update_fields=["full_name", "updated_at"])
    if "tags" in updates:
        lead.save()
        set_tags(lead, updates["tags"], by)


@transaction.atomic
def update_lead(lead: Lead, updates: dict, by: User) -> Lead:
    lead = Lead.objects.select_for_update().get(pk=lead.pk)
    apply_updates(lead, updates, by)
    lead.save()
    return lead


def set_tags(lead: Lead, tags, by: User | None) -> None:
    current = set(lead.tags.all())
    new = set(tags)
    for tag in sorted(new - current, key=lambda t: t.id):
        log_event(lead, EventKind.TAG_ADDED, by, tag=_ref(tag))
    for tag in sorted(current - new, key=lambda t: t.id):
        log_event(lead, EventKind.TAG_REMOVED, by, tag=_ref(tag))
    lead.tags.set(new)


@transaction.atomic
def bulk_tag(qs: QuerySet[Lead], tag, by: User, *, add: bool) -> int:
    leads = list(qs)
    has_tag = set(tag.leads.filter(id__in=[lead.id for lead in leads]).values_list("id", flat=True))
    changed = [lead for lead in leads if (lead.id in has_tag) != add]
    (tag.leads.add if add else tag.leads.remove)(*changed)
    LeadEvent.objects.bulk_create([
        LeadEvent(lead=lead, kind=EventKind.TAG_ADDED if add else EventKind.TAG_REMOVED, actor=by,
                  data={"tag": _ref(tag)}) for lead in changed])
    return len(leads)


# ---------- ommaviy amallar ----------

def bulk_move(qs: QuerySet[Lead], stage: Stage, by: User) -> tuple[int, list[dict]]:
    """Har lid alohida move_lead orqali — etap shartlari har biri uchun tekshiriladi.
    Shart yetishmagan lid o'tmaydi va sababi bilan qaytadi, qolganlari o'tadi."""
    moved, failed = 0, []
    for lead in qs.select_related("contact").order_by("id"):
        if lead.stage_id == stage.id:
            continue
        try:
            move_lead(lead, stage, by)
            moved += 1
        except (ValidationError, PermissionDenied) as exc:
            failed.append({"id": lead.id, "title": lead.contact.full_name or f"Lid #{lead.id}",
                           "detail": _flat_detail(exc.detail)})
    return moved, failed


def _flat_detail(detail) -> str:
    if isinstance(detail, dict):
        return " ".join(_flat_detail(v) for v in detail.values())
    if isinstance(detail, list):
        return " ".join(_flat_detail(v) for v in detail)
    return str(detail)


@transaction.atomic
def reassign_leads(qs: QuerySet[Lead], to_user: User, by: User, *, as_office: bool = False) -> int:
    field = "office_manager" if as_office else "responsible"
    role = Role.OFFICE_MANAGER if as_office else Role.OPERATOR
    if by.role != Role.ROP:
        raise PermissionDenied("Mas'ulni faqat ROP almashtiradi.")
    if to_user.role != role or not to_user.is_active:
        raise ValidationError({"to_user": "Bu xodim mos rolda emas yoki o'chirilgan."})
    leads = list(qs.select_related(field))
    kind = EventKind.OFFICE_MANAGER_CHANGED if as_office else EventKind.RESPONSIBLE_CHANGED
    LeadEvent.objects.bulk_create([
        LeadEvent(lead=lead, kind=kind, actor=by,
                  data={"old": _user_ref(getattr(lead, field)), "new": _user_ref(to_user)})
        for lead in leads if getattr(lead, f"{field}_id") != to_user.id])
    return Lead.objects.filter(id__in=[lead.id for lead in leads]).update(
        **{field: to_user, "updated_at": timezone.now()})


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
    LeadEvent.objects.bulk_create([
        LeadEvent(lead=lead, kind=EventKind.STAGE_CHANGED, actor=by,
                  data={"old": _ref(stage), "new": _ref(move_to), "reason": "Etap o'chirildi"})
        for lead in leads
    ])
    closed_at = None if move_to.kind == StageKind.OPEN else now
    return Lead.objects.filter(id__in=[lead.id for lead in leads]).update(
        stage=move_to, stage_changed_at=now, closed_at=closed_at, updated_at=now)


# ---------- o'chirish va birlashtirish (faqat ROP) ----------

def _only_rop(by: User) -> None:
    if by.role != Role.ROP:
        raise PermissionDenied("Faqat ROP.")


@transaction.atomic
def delete_lead(lead: Lead, by: User) -> None:
    """Lidni butunlay o'chiradi. Bron, sotuv yoki shartnomasi bor lid o'chirilmaydi — u yopiladi."""
    _only_rop(by)
    lead = Lead.objects.select_for_update().get(pk=lead.pk)
    blockers = [r.related_model._meta.verbose_name for r in Lead._meta.related_objects
                if r.on_delete.__name__ == "PROTECT"
                and r.related_model._base_manager.filter(**{r.field.name: lead}).exists()]
    if blockers:
        raise ValidationError({"detail": f"Lidda {', '.join(map(str, blockers))} bor — o'chirib bo'lmaydi. "
                                         "Uni yo'qotilgan etapga o'tkazing yoki boshqa lid bilan birlashtiring."})
    contact = lead.contact
    lead.delete()
    if not contact.leads.exists():
        contact.delete()


@transaction.atomic
def merge_leads(target: Lead, source: Lead, by: User) -> Lead:
    """`source` ni `target` ga qo'shadi va o'chiradi. Ikkala lidning lentasi, vazifalari, izohlari,
    qo'ng'iroqlari, uchrashuv/bron/shartnomalari `target` da qoladi. Telefonlar va teglar qo'shiladi,
    `target` dagi bo'sh maydonlar `source` dan to'ldiriladi (to'ldirilganlari o'zgarmaydi)."""
    _only_rop(by)
    if target.pk == source.pk:
        raise ValidationError({"source": "Lidni o'zi bilan birlashtirib bo'lmaydi."})
    target = Lead.objects.select_for_update().get(pk=target.pk)
    source = Lead.objects.select_for_update().get(pk=source.pk)
    if target.pipeline_id != source.pipeline_id:
        raise ValidationError({"source": "Lidlar bitta voronkada bo'lishi kerak."})

    # Bog'liq yozuvlar (boshqa modullarni import qilmasdan): har bir FK `target` ga ko'chadi.
    for rel in Lead._meta.related_objects:
        if rel.many_to_one or rel.one_to_many:
            rel.related_model._base_manager.filter(**{rel.field.name: source}).update(**{rel.field.name: target})

    filled = []
    for code, value in source.custom_data.items():
        if target.custom_data.get(code) in (None, "", []):
            target.custom_data[code] = value
            filled.append(code)
    for field in ("amount", "source", "quality", "campaign", "responsible", "office_manager"):
        if not getattr(target, field) and getattr(source, field):
            setattr(target, field, getattr(source, field))
            if field == "amount":
                target.currency = source.currency
    target.tags.add(*source.tags.all())
    target.repeat_count += source.repeat_count + 1

    source_contact = source.contact
    if source_contact.pk != target.contact_id:
        phones = list(source_contact.phones.values_list("phone", flat=True))
        ContactPhone.objects.filter(contact=source_contact).update(contact=target.contact, is_primary=False)
        if not target.contact.full_name and source_contact.full_name:
            target.contact.full_name = source_contact.full_name
            target.contact.save(update_fields=["full_name", "updated_at"])
    else:
        phones = []
    target.save()
    log_event(target, EventKind.LEAD_MERGED, by, source_id=source.pk,
              source_name=source_contact.full_name, phones=phones, filled=filled)
    source.delete()
    if source_contact.pk != target.contact_id and not source_contact.leads.exists():
        source_contact.delete()
    return target
