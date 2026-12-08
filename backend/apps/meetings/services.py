"""Uchrashuv qoidalari (TZ 3.3): operator faqat bo'sh soatni tanlaydi, bitta vaqtga ikki mijoz yozilmaydi,
kelmagan mijoz vazifa bilan operatorga qaytadi."""
from datetime import date, datetime, timedelta

from django.db import IntegrityError, transaction
from django.db.models import Q, QuerySet
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Role, User
from apps.crm.models import EventKind, Lead
from apps.crm.services import log_event, touch, visible_leads

from .models import ACTIVE_STATUSES, DayOff, Meeting, MeetingStatus, WorkSchedule

NO_SHOW_TASK_TEXT = "Mijoz uchrashuvga kelmadi — qayta bog'laning"


class SlotTaken(ValidationError):
    status_code = 409
    default_detail = "Bu vaqt band. Boshqa bo'sh soatni tanlang."


# ---------- ko'rinish ----------

def visible_meetings(user: User) -> QuerySet[Meeting]:
    qs = Meeting.objects.all()
    if user.role == Role.ROP:
        return qs
    if user.role == Role.OFFICE_MANAGER:
        return qs.filter(office_manager=user)
    return qs.filter(lead__in=visible_leads(user))


# ---------- bo'sh soatlar ----------

def _aware(day: date, t) -> datetime:
    return timezone.make_aware(datetime.combine(day, t))


def _build_slots(day: date, schedules, busy, now, include_past: bool) -> list[dict]:
    slots = []
    for sch in schedules:
        step = timedelta(minutes=sch.slot_minutes)
        start, end = _aware(day, sch.start_time), _aware(day, sch.end_time)
        while start + step <= end:
            stop = start + step
            if include_past or start >= now:
                free = start >= now and not any(b0 < stop and b1 > start for b0, b1 in busy)
                slots.append({"starts_at": start, "ends_at": stop, "is_free": free})
            start = stop
    slots.sort(key=lambda s: s["starts_at"])
    return slots


def slots_range(managers, first_day: date, days: int, *, include_past: bool = False) -> list[dict]:
    """Bir nechta ofis menejeri va kunlar uchun slotlar — bazaga 3 ta so'rov bilan.
    Qaytaradi: [{"office_manager", "date", "slots": [{"starts_at", "ends_at", "is_free"}]}]."""
    managers = list(managers)
    ids = [m.id for m in managers]
    last_day = first_day + timedelta(days=days - 1)
    range_start = _aware(first_day, datetime.min.time())
    range_end = _aware(last_day + timedelta(days=1), datetime.min.time())
    schedules: dict = {}
    for sch in WorkSchedule.objects.filter(office_manager_id__in=ids).order_by("start_time"):
        schedules.setdefault((sch.office_manager_id, sch.weekday), []).append(sch)
    days_off = set(DayOff.objects.filter(office_manager_id__in=ids, date__range=(first_day, last_day))
                   .values_list("office_manager_id", "date"))
    busy: dict = {}
    for om_id, b0, b1 in Meeting.objects.filter(office_manager_id__in=ids, status__in=ACTIVE_STATUSES,
                                                starts_at__lt=range_end, ends_at__gt=range_start) \
            .values_list("office_manager_id", "starts_at", "ends_at"):
        busy.setdefault(om_id, []).append((b0, b1))
    now = timezone.now()
    result = []
    for om in managers:
        for i in range(days):
            day = first_day + timedelta(days=i)
            slots = [] if (om.id, day) in days_off else _build_slots(
                day, schedules.get((om.id, day.weekday()), []), busy.get(om.id, []), now, include_past)
            result.append({"office_manager": om, "date": day, "slots": slots})
    return result


def day_slots(office_manager: User, day: date, *, include_past: bool = False) -> list[dict]:
    """Bitta ofis menejerining bir kunlik slotlari."""
    return slots_range([office_manager], day, 1, include_past=include_past)[0]["slots"]


def find_slot(office_manager: User, starts_at: datetime) -> dict | None:
    local_day = timezone.localtime(starts_at).date()
    return next((s for s in day_slots(office_manager, local_day, include_past=True)
                 if s["starts_at"] == starts_at), None)


def _check_office_manager(user: User) -> None:
    if user.role != Role.OFFICE_MANAGER or not user.is_active:
        raise ValidationError({"office_manager": "Faol ofis menejerini tanlang."})


def _resolve_time(office_manager: User, starts_at: datetime, by: User, ends_at: datetime | None,
                  outside_schedule: bool) -> datetime:
    """Operator faqat jadvaldagi bo'sh slotni oladi. Ofis menejeri va ROP jadvaldan tashqari ham yoza oladi
    (masalan, mijoz qo'ng'iroqsiz kelsa) — lekin ustma-ust tushish baribir taqiqlangan."""
    if outside_schedule:
        if by.role == Role.OPERATOR:
            raise PermissionDenied("Operator faqat bo'sh soatni tanlay oladi.")
        if ends_at is None:
            raise ValidationError({"ends_at": "Jadvaldan tashqari uchrashuv uchun tugash vaqti kerak."})
        if ends_at <= starts_at:
            raise ValidationError({"ends_at": "Tugash vaqti boshlanishidan keyin bo'lsin."})
        return ends_at
    slot = find_slot(office_manager, starts_at)
    if slot is None:
        raise ValidationError({"starts_at": "Bu vaqt ofis menejerining ish jadvalida yo'q."})
    if slot["starts_at"] < timezone.now():
        raise ValidationError({"starts_at": "O'tib ketgan vaqt."})
    if not slot["is_free"]:
        raise SlotTaken()
    return slot["ends_at"]


def _save_meeting(meeting: Meeting) -> None:
    """ExclusionConstraint ikki so'rov bir vaqtda kelganda ham ikkinchisini to'xtatadi.
    Oldin ofis menejeri qatori qulflanadi: bir menejerga yozish navbat bilan bo'ladi, aks holda parallel
    yozuvlar constraint tekshiruvida bir-birini kutib 'deadlock' (500) beradi."""
    User.objects.select_for_update().filter(pk=meeting.office_manager_id).exists()
    try:
        with transaction.atomic():
            meeting.save()
    except IntegrityError as exc:
        if "meeting_no_overlap" in str(exc):
            raise SlotTaken() from None
        raise


def _ref(meeting: Meeting) -> dict:
    return {"meeting_id": meeting.id, "starts_at": meeting.starts_at.isoformat(),
            "office_manager": {"id": meeting.office_manager_id, "name": str(meeting.office_manager)}}


# ---------- amallar ----------

@transaction.atomic
def schedule_meeting(lead: Lead, by: User, *, office_manager: User, starts_at: datetime,
                     ends_at: datetime | None = None, summary: str = "", outside_schedule: bool = False) -> Meeting:
    if lead.closed_at is not None:
        raise ValidationError({"lead": "Yopilgan lidga uchrashuv belgilab bo'lmaydi."})
    _check_office_manager(office_manager)
    if by.role == Role.OFFICE_MANAGER and office_manager != by:
        raise PermissionDenied("Ofis menejeri faqat o'ziga uchrashuv yozadi.")
    ends_at = _resolve_time(office_manager, starts_at, by, ends_at, outside_schedule)
    meeting = Meeting(lead=lead, office_manager=office_manager, starts_at=starts_at, ends_at=ends_at,
                      summary=summary.strip(), booked_by=by)
    _save_meeting(meeting)
    if lead.office_manager_id != office_manager.id:
        old = lead.office_manager
        Lead.objects.filter(pk=lead.pk).update(office_manager=office_manager)
        lead.office_manager = office_manager
        log_event(lead, EventKind.OFFICE_MANAGER_CHANGED, by,
                  old={"id": old.id, "name": str(old)} if old else None,
                  new={"id": office_manager.id, "name": str(office_manager)})
    log_event(lead, EventKind.MEETING_SCHEDULED, by, **_ref(meeting))
    touch(lead)
    return meeting


def _lock(meeting: Meeting) -> Meeting:
    return Meeting.objects.select_for_update().select_related("lead", "office_manager").get(pk=meeting.pk)


def _check_can_handle(meeting: Meeting, by: User) -> None:
    if by.role == Role.OPERATOR:
        raise PermissionDenied("Mijozni kutib olishni ofis menejeri belgilaydi.")
    if by.role == Role.OFFICE_MANAGER and meeting.office_manager_id != by.id:
        raise PermissionDenied("Bu uchrashuv sizga biriktirilmagan.")


def _set_status(meeting: Meeting, status: str, by: User) -> None:
    meeting.status = status
    meeting.status_changed_at = timezone.now()
    meeting.status_changed_by = by


@transaction.atomic
def mark_arrived(meeting: Meeting, by: User) -> Meeting:
    meeting = _lock(meeting)
    _check_can_handle(meeting, by)
    if meeting.status != MeetingStatus.SCHEDULED:
        raise ValidationError({"status": "Faqat belgilangan uchrashuvni 'Keldi' qilish mumkin."})
    if meeting.starts_at > timezone.now() + timedelta(hours=2):
        raise ValidationError({"status": "Uchrashuv vaqti hali kelmagan."})
    _set_status(meeting, MeetingStatus.ARRIVED, by)
    meeting.save()
    log_event(meeting.lead, EventKind.MEETING_ARRIVED, by, **_ref(meeting))
    touch(meeting.lead)
    return meeting


@transaction.atomic
def mark_no_show(meeting: Meeting, by: User) -> Meeting:
    """Kelmagan mijoz vazifa bilan operatorga qaytadi (TZ 3.3)."""
    from apps.activity.models import Task  # aylana importdan qochish

    meeting = _lock(meeting)
    _check_can_handle(meeting, by)
    if meeting.status != MeetingStatus.SCHEDULED:
        raise ValidationError({"status": "Faqat belgilangan uchrashuvni 'Kelmadi' qilish mumkin."})
    if meeting.starts_at > timezone.now():
        raise ValidationError({"status": "Uchrashuv vaqti hali kelmagan."})
    _set_status(meeting, MeetingStatus.NO_SHOW, by)
    meeting.save()
    lead = meeting.lead
    log_event(lead, EventKind.MEETING_NO_SHOW, by, **_ref(meeting))
    if lead.responsible_id and lead.responsible.is_active:
        # Mas'ul operatorga vazifa: tekshiruvlarsiz yaratiladi (operator o'zi qo'ymayapti).
        task = Task.objects.create(lead=lead, text=NO_SHOW_TASK_TEXT, responsible=lead.responsible,
                                   due_at=timezone.now() + timedelta(minutes=15), created_by=by)
        log_event(lead, EventKind.TASK_CREATED, by, task_id=task.id, text=task.text,
                  due_at=task.due_at.isoformat(),
                  responsible={"id": lead.responsible_id, "name": str(lead.responsible)})
    touch(lead)
    return meeting


@transaction.atomic
def reschedule(meeting: Meeting, by: User, *, starts_at: datetime, office_manager: User | None = None,
               ends_at: datetime | None = None, outside_schedule: bool = False) -> Meeting:
    """Vaqtni ko'chirish (kalendarda sudrash). Boshqa ofis menejeriga ham o'tkazsa bo'ladi."""
    meeting = _lock(meeting)
    if meeting.status != MeetingStatus.SCHEDULED:
        raise ValidationError({"status": "Faqat belgilangan uchrashuv ko'chiriladi."})
    if by.role == Role.OFFICE_MANAGER and meeting.office_manager_id != by.id:
        raise PermissionDenied("Bu uchrashuv sizga biriktirilmagan.")
    target = office_manager or meeting.office_manager
    _check_office_manager(target)
    if by.role == Role.OFFICE_MANAGER and target != by:
        raise PermissionDenied("Boshqa ofis menejeriga faqat operator yoki ROP o'tkazadi.")
    old = _ref(meeting)
    # Eski vaqtni bo'shatib, yangisini tekshiramiz (o'z slotiga qaytish ham mumkin).
    meeting.status = MeetingStatus.CANCELLED
    meeting.save(update_fields=["status"])
    new_end = _resolve_time(target, starts_at, by, ends_at, outside_schedule)
    meeting.status = MeetingStatus.SCHEDULED
    meeting.office_manager, meeting.starts_at, meeting.ends_at = target, starts_at, new_end
    meeting.reminded_at = None
    meeting.reschedule_count += 1
    _save_meeting(meeting)
    lead = meeting.lead
    if lead.office_manager_id != target.id:
        Lead.objects.filter(pk=lead.pk).update(office_manager=target)
    log_event(lead, EventKind.MEETING_RESCHEDULED, by, old=old, new=_ref(meeting))
    touch(lead)
    return meeting


@transaction.atomic
def cancel(meeting: Meeting, by: User, reason: str) -> Meeting:
    meeting = _lock(meeting)
    if meeting.status != MeetingStatus.SCHEDULED:
        raise ValidationError({"status": "Faqat belgilangan uchrashuv bekor qilinadi."})
    if by.role == Role.OFFICE_MANAGER and meeting.office_manager_id != by.id:
        raise PermissionDenied("Bu uchrashuv sizga biriktirilmagan.")
    reason = (reason or "").strip()
    if not reason:
        raise ValidationError({"reason": "Sababni yozing."})
    _set_status(meeting, MeetingStatus.CANCELLED, by)
    meeting.cancel_reason = reason
    meeting.save()
    log_event(meeting.lead, EventKind.MEETING_CANCELLED, by, reason=reason, **_ref(meeting))
    return meeting


@transaction.atomic
def transfer_future_meetings(from_user: User, to_user: User, by: User) -> int:
    """Ofis menejeri ishdan ketsa yoki kasal bo'lsa — kelajakdagi uchrashuvlari boshqasiga (TZ 3.5).
    Vaqt to'qnashsa hech narsa o'zgarmaydi va qaysi uchrashuvlar to'qnashgani aytiladi."""
    _check_office_manager(to_user)
    meetings = list(Meeting.objects.select_for_update().filter(
        office_manager=from_user, status=MeetingStatus.SCHEDULED, starts_at__gte=timezone.now()))
    conflicts = [m.id for m in meetings if Meeting.objects.filter(
        office_manager=to_user, status__in=ACTIVE_STATUSES, starts_at__lt=m.ends_at, ends_at__gt=m.starts_at
    ).exists()]
    if conflicts:
        raise SlotTaken({"detail": "Yangi ofis menejerida shu vaqtlar band. Avval ularni ko'chiring.",
                         "meetings": conflicts})
    for m in meetings:
        m.office_manager = to_user
        _save_meeting(m)
        log_event(m.lead, EventKind.MEETING_RESCHEDULED, by, old={"meeting_id": m.id, "office_manager": {
            "id": from_user.id, "name": str(from_user)}}, new=_ref(m))
    Lead.objects.filter(id__in=[m.lead_id for m in meetings]).update(office_manager=to_user)
    return len(meetings)


# ---------- crm etap sharti va o'tish oynasi ----------

def check_upcoming_meeting(lead: Lead) -> str | None:
    ok = Meeting.objects.filter(lead=lead, status=MeetingStatus.SCHEDULED, starts_at__gte=timezone.now()).exists()
    return None if ok else "Uchrashuv kuni, soati va ofis menejerini belgilang."


def create_from_move_dialog(lead: Lead, extras: dict, by: User) -> None:
    data = extras.get("meeting")
    if data:
        schedule_meeting(lead, by, office_manager=data["office_manager"], starts_at=data["starts_at"],
                         summary=data.get("summary", ""))
