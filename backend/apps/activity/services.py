"""Vazifa va izoh qoidalari (TZ 4)."""
from datetime import datetime, time, timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q, QuerySet
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Role, User
from apps.crm.models import EventKind, Lead
from apps.crm.services import log_event, touch, visible_leads

from .models import Note, NoteKind, NoteRevision, Task

# ---------- muddat ----------

DUE_PRESETS = [("15m", "15 daqiqa"), ("1h", "1 soat"), ("today", "Bugun"), ("tomorrow", "Ertaga"),
               ("week", "1 hafta")]
WORKDAY_END = time(18, 0)
WORKDAY_START = time(10, 0)


def _local_at(day, t: time) -> datetime:
    return timezone.make_aware(datetime.combine(day, t))


def resolve_due_preset(preset: str, now: datetime | None = None) -> datetime:
    """Tez muddat tugmalari (TZ 4). 'Bugun' — ish kuni oxiri, 'Ertaga'/'1 hafta' — ertalab 10:00."""
    now = now or timezone.now()
    today = timezone.localtime(now).date()
    if preset == "15m":
        return now + timedelta(minutes=15)
    if preset == "1h":
        return now + timedelta(hours=1)
    if preset == "today":
        end = _local_at(today, WORKDAY_END)
        return end if end > now + timedelta(minutes=15) else now + timedelta(minutes=15)
    if preset == "tomorrow":
        return _local_at(today + timedelta(days=1), WORKDAY_START)
    if preset == "week":
        return _local_at(today + timedelta(days=7), WORKDAY_START)
    raise ValidationError({"due_preset": "Noma'lum muddat."})


# ---------- ko'rinish ----------

def visible_tasks(user: User) -> QuerySet[Task]:
    qs = Task.objects.all()
    if user.role == Role.ROP:
        return qs
    return qs.filter(Q(responsible=user) | Q(lead__in=visible_leads(user)))


def lead_for(user: User, lead_id: int) -> Lead:
    lead = visible_leads(user).filter(pk=lead_id).first()
    if lead is None:
        from django.http import Http404
        raise Http404
    return lead


def bucket_filter(qs: QuerySet[Task], bucket: str) -> QuerySet[Task]:
    """Muddati o'tgan / bugun / ertaga / keyingi / bajarilgan — mahalliy (Toshkent) kun bo'yicha."""
    now = timezone.now()
    today = timezone.localdate()
    tomorrow_start = _local_at(today + timedelta(days=1), time.min)
    after_tomorrow = _local_at(today + timedelta(days=2), time.min)
    open_qs = qs.filter(completed_at__isnull=True)
    return {
        "overdue": open_qs.filter(due_at__lt=now),
        "today": open_qs.filter(due_at__gte=now, due_at__lt=tomorrow_start),
        "tomorrow": open_qs.filter(due_at__gte=tomorrow_start, due_at__lt=after_tomorrow),
        "later": open_qs.filter(due_at__gte=after_tomorrow),
        "open": open_qs,
        "done": qs.filter(completed_at__isnull=False),
    }[bucket]


# ---------- vazifa ----------

def _can_manage(task: Task, user: User) -> bool:
    return user.role == Role.ROP or user.id in (task.responsible_id, task.created_by_id)


def _check_responsible(lead: Lead, responsible: User, by: User) -> None:
    if not responsible.is_active:
        raise ValidationError({"responsible": "Xodim o'chirilgan."})
    if by.role != Role.ROP and responsible != by:
        raise PermissionDenied("Vazifani faqat o'zingizga qo'ya olasiz.")



def bulk_create_tasks(leads, by: User, *, due_at: datetime, text: str = "", task_type=None) -> tuple[int, list[dict]]:
    """Ommaviy vazifa (TZ 3.5). Vazifa lidning mas'uliga qo'yiladi (ROP qo'yganda), boshqalar — o'zlariga.
    Yopilgan lid o'tkazib yuboriladi va sababi bilan qaytadi."""
    created, failed = 0, []
    for lead in leads:
        responsible = (lead.responsible or lead.office_manager or by) if by.role == Role.ROP else by
        if not responsible.is_active:
            responsible = by
        try:
            create_task(lead, by, due_at=due_at, text=text, task_type=task_type, responsible=responsible)
            created += 1
        except (ValidationError, PermissionDenied) as exc:
            detail = exc.detail
            if isinstance(detail, dict):
                detail = "; ".join(str(v[0] if isinstance(v, list) else v) for v in detail.values())
            failed.append({"id": lead.id, "title": lead.contact.full_name or f"Lid #{lead.id}", "detail": str(detail)})
    return created, failed

@transaction.atomic
def create_task(lead: Lead, by: User, *, due_at: datetime, text: str = "", task_type=None,
                responsible: User | None = None) -> Task:
    if lead.closed_at is not None:
        raise ValidationError({"lead": "Yopilgan lidga vazifa qo'yib bo'lmaydi."})
    if due_at < timezone.now() - timedelta(minutes=1):
        raise ValidationError({"due_at": "Muddat o'tgan vaqt bo'lishi mumkin emas."})
    if task_type is not None and not task_type.is_active:
        raise ValidationError({"task_type": "Vazifa turi o'chirilgan."})
    responsible = responsible or by
    _check_responsible(lead, responsible, by)
    task = Task.objects.create(lead=lead, task_type=task_type, text=text.strip(), due_at=due_at,
                               responsible=responsible, created_by=by)
    log_event(lead, EventKind.TASK_CREATED, by, task_id=task.id, text=task.text,
              due_at=task.due_at.isoformat(), responsible={"id": responsible.id, "name": str(responsible)})
    touch(lead)
    return task


@transaction.atomic
def update_task(task: Task, by: User, data: dict) -> Task:
    task = Task.objects.select_for_update().get(pk=task.pk)
    if task.is_done:
        raise ValidationError({"detail": "Bajarilgan vazifani o'zgartirib bo'lmaydi."})
    if not _can_manage(task, by):
        raise PermissionDenied("Bu vazifani faqat mas'ul, qo'ygan xodim yoki ROP o'zgartiradi.")
    if "responsible" in data and data["responsible"] != task.responsible:
        _check_responsible(task.lead, data["responsible"], by)
    if "due_at" in data and data["due_at"] < timezone.now() - timedelta(minutes=1):
        raise ValidationError({"due_at": "Muddat o'tgan vaqt bo'lishi mumkin emas."})
    if ("due_at" in data and data["due_at"] != task.due_at) or \
            ("responsible" in data and data["responsible"] != task.responsible):
        task.reminded_at = task.escalated_at = None  # yangi muddat/mas'ulga eslatma qaytadan boradi
    for field in ("text", "due_at", "task_type", "responsible"):
        if field in data:
            setattr(task, field, data[field])
    task.save()
    return task


@transaction.atomic
def complete_task(task: Task, by: User, result: str) -> Task:
    """Yopishda natija majburiy; keyin tizim yangi vazifa so'raydi (javobdagi lead_has_open_task)."""
    task = Task.objects.select_for_update().get(pk=task.pk)
    if task.is_done:
        raise ValidationError({"detail": "Vazifa allaqachon bajarilgan."})
    if not _can_manage(task, by):
        raise PermissionDenied("Bu vazifani faqat mas'ul, qo'ygan xodim yoki ROP yopadi.")
    result = (result or "").strip()
    if not result:
        raise ValidationError({"result": "Natijani yozing."})
    task.completed_at = timezone.now()
    task.completed_by = by
    task.result = result
    task.save()
    log_event(task.lead, EventKind.TASK_COMPLETED, by, task_id=task.id, text=task.text, result=result)
    touch(task.lead)
    return task


def lead_has_open_task(lead: Lead) -> bool:
    return Task.objects.filter(lead=lead, completed_at__isnull=True).exists()


# ---------- izoh ----------

def _detect_kind(upload) -> str:
    ctype = getattr(upload, "content_type", "") or ""
    if ctype.startswith("image/"):
        return NoteKind.IMAGE
    if ctype.startswith("audio/"):
        return NoteKind.VOICE
    return NoteKind.FILE


@transaction.atomic
def create_note(lead: Lead, by: User, *, text: str = "", attachment=None, mentions=(),
                is_pinned: bool = False) -> Note:
    text = (text or "").strip()
    if not text and not attachment:
        raise ValidationError({"text": "Izoh matni yoki fayl kerak."})
    if attachment is not None and attachment.size > settings.NOTE_MAX_UPLOAD_MB * 1024 * 1024:
        raise ValidationError({"attachment": f"Fayl {settings.NOTE_MAX_UPLOAD_MB} MB dan katta bo'lmasin."})
    inactive = [u.id for u in mentions if not u.is_active]
    if inactive:
        raise ValidationError({"mentions": f"O'chirilgan xodimlar: {inactive}"})
    note = Note.objects.create(lead=lead, author=by, text=text, is_pinned=is_pinned,
                               kind=_detect_kind(attachment) if attachment else NoteKind.TEXT)
    if attachment is not None:
        note.attachment.save(attachment.name, attachment, save=True)
    if mentions:
        note.mentions.set(mentions)
    # Izoh lentada o'zi ko'rinadi; voqea hisobot va "kim nima qildi" uchun yoziladi.
    log_event(lead, EventKind.NOTE_ADDED, by, note_id=note.id)
    touch(lead)
    return note


@transaction.atomic
def edit_note(note: Note, by: User, text: str) -> Note:
    """Faqat muallif tahrirlaydi; eski matn tarixda qoladi (TZ 4: o'chirilmaydi, tahrir tarixi saqlanadi)."""
    note = Note.objects.select_for_update().get(pk=note.pk)
    if note.author_id != by.id:
        raise PermissionDenied("Izohni faqat muallif tahrirlaydi.")
    text = (text or "").strip()
    if not text and not note.attachment:
        raise ValidationError({"text": "Matn bo'sh bo'lmasin."})
    if text == note.text:
        return note
    NoteRevision.objects.create(note=note, text=note.text, edited_by=by)
    note.text = text
    note.edited_at = timezone.now()
    note.save(update_fields=["text", "edited_at", "updated_at"])
    return note


def set_pinned(note: Note, pinned: bool) -> Note:
    note.is_pinned = pinned
    note.save(update_fields=["is_pinned", "updated_at"])
    return note


# ---------- crm etap shartlari ----------

def check_open_task(lead: Lead) -> str | None:
    ok = Task.objects.filter(lead=lead, completed_at__isnull=True, due_at__gte=timezone.now()).exists()
    return None if ok else "Keyingi vazifani qo'ying (sana va soat)."


def check_note_in_stage(lead: Lead) -> str | None:
    ok = Note.objects.filter(lead=lead, created_at__gte=lead.stage_changed_at).exists()
    return None if ok else "Izoh yozing."


def create_from_move_dialog(lead: Lead, extras: dict, by: User) -> None:
    """Etapga o'tish oynasida yozilgan vazifa va izohni yaratadi (tekshiruvdan oldin)."""
    task = extras.get("task")
    if task:
        due_at = task.get("due_at") or resolve_due_preset(task.get("due_preset") or "")
        create_task(lead, by, due_at=due_at, text=task.get("text", ""), task_type=task.get("task_type"))
    note = (extras.get("note") or "").strip()
    if note:
        create_note(lead, by, text=note)
