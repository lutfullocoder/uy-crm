"""Telefoniya qoidalari (TZ 4): qo'ng'iroq lid kartasiga tushadi, notanish raqamdan lid ochiladi,
javobsiz kiruvchi qo'ng'iroqqa 'qayta qo'ng'iroq' vazifasi qo'yiladi."""
import hmac
import logging
from datetime import datetime, timedelta
from datetime import timezone as dt_timezone

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import User
from apps.activity.models import Task
from apps.automation.models import NotificationKind
from apps.automation.services import lead_title, next_work_moment, notify
from apps.configurator.models import CompanySettings, ReferenceItem, ReferenceKind, TaskType
from apps.crm.models import EventKind, Lead
from apps.crm.services import (
    clean_phone, find_lead_by_phone, intake_lead, log_event, normalize_phone, touch, visible_leads,
)

from . import pbx
from .models import Call, CallDirection, CallStatus

log = logging.getLogger(__name__)

INBOUND_SOURCE = "Kiruvchi qo'ng'iroq"
CALLBACK_TEXT = "Javobsiz qo'ng'iroq — qayta qo'ng'iroq qiling"
# onlinePBX voqea nomlari; boshqacha nom kelsa maydonlarga qarab aniqlanadi.
END_EVENTS = {"call_end", "call_hangup", "hangup", "call_missed", "call_finished"}
ANSWER_EVENTS = {"call_answered", "call_answer", "answer", "call_bridge"}


def check_webhook_token(token: str) -> bool:
    expected = settings.ONLINEPBX_WEBHOOK_TOKEN
    return bool(expected) and hmac.compare_digest(expected, token or "")


def _is_extension(value: str) -> bool:
    return value.isdigit() and len(value) <= 6


def _phone_or_blank(raw: str) -> str:
    try:
        return normalize_phone(raw)
    except ValidationError:
        return ""


def _int(value) -> int:
    try:
        return max(int(float(value)), 0)
    except (TypeError, ValueError):
        return 0


def _ts(value) -> datetime | None:
    seconds = _int(value)
    return datetime.fromtimestamp(seconds, tz=dt_timezone.utc) if seconds > 1_000_000_000 else None


def parse_event(data) -> dict | None:
    """PBX ma'lumotidan kerakli maydonlar. Ichki (xodim-xodim) qo'ng'iroq va uuid'siz so'rov — None."""
    get = lambda key: str(data.get(key) or "").strip()  # noqa: E731
    uuid, direction = get("uuid"), get("direction").lower()
    if not uuid or direction not in CallDirection.values:
        return None
    caller, callee = get("caller") or get("caller_number"), get("callee") or get("callee_number")
    client, ext = (caller, callee) if direction == CallDirection.INBOUND else (callee, caller)
    event = get("event").lower()
    has_totals = bool(get("call_duration"))
    return {
        "uuid": uuid[:64],
        "direction": direction,
        "event": event,
        "phone": _phone_or_blank(client),
        "extension": ext if _is_extension(ext) else "",
        "started_at": _ts(get("date")),
        "duration": _int(get("call_duration")),
        "talk": _int(get("dialog_duration")),
        "hangup_cause": get("hangup_cause")[:60],
        "recording_url": get("download_url") if get("download_url").startswith("https://") else "",
        "is_end": event in END_EVENTS or (event not in ANSWER_EVENTS and has_totals),
        "is_answer": event in ANSWER_EVENTS,
    }


def _inbound_source() -> ReferenceItem | None:
    return ReferenceItem.objects.filter(kind=ReferenceKind.SOURCE, name=INBOUND_SOURCE, is_active=True).first()


@transaction.atomic
def handle_pbx_event(data) -> Call | None:
    """Bitta webhook. Bir qo'ng'iroq uchun bir nechta voqea keladi (boshlandi, javob berildi, tugadi) —
    hammasi bitta Call yozuviga yig'iladi; tugagan qo'ng'iroq qayta kelsa e'tiborsiz qoldiriladi."""
    ev = parse_event(data)
    if ev is None:
        return None
    now = timezone.now()
    call, created = Call.objects.select_for_update().get_or_create(external_id=ev["uuid"], defaults={
        "direction": ev["direction"], "phone": ev["phone"], "extension": ev["extension"],
        "started_at": ev["started_at"] or now,
    })
    if call.ended_at is not None:
        return call
    raw = {k: str(v)[:300] for k, v in (data.items() if hasattr(data, "items") else []) if k != "download_url"}
    call.raw = {**call.raw, ev["event"] or "event": raw}
    if ev["extension"] and not call.extension:
        call.extension = ev["extension"]
    if call.extension and call.user_id is None:
        call.user = User.objects.filter(pbx_extension=call.extension, is_active=True).first()
    if call.lead_id is None and call.phone:
        call.lead = find_lead_by_phone(call.phone)
        if call.lead is None and call.direction == CallDirection.INBOUND:
            # TZ 4: notanish raqamdan kiruvchi qo'ng'iroq — yangi lid (taqsimlash hook'i operatorga beradi)
            call.lead, _ = intake_lead(phone=call.phone, source=_inbound_source())

    if ev["is_end"]:
        _finish(call, ev, now)
    elif ev["is_answer"]:
        call.status, call.answered_at = CallStatus.IN_PROGRESS, call.answered_at or now
    if created and call.direction == CallDirection.INBOUND and call.lead and not ev["is_end"]:
        _announce_incoming(call)
    call.save()
    return call


def _finish(call: Call, ev: dict, now: datetime) -> None:
    call.duration, call.talk_seconds = ev["duration"], ev["talk"]
    call.status = CallStatus.ANSWERED if call.talk_seconds > 0 else CallStatus.MISSED
    call.ended_at = now
    if call.talk_seconds and call.answered_at is None:
        call.answered_at = call.ended_at - timedelta(seconds=call.talk_seconds)
    call.hangup_cause = ev["hangup_cause"]
    call.recording_url = ev["recording_url"] or call.recording_url
    if call.lead is None:
        return
    log_event(call.lead, EventKind.CALL, call.user, call_id=call.pk, direction=call.direction, status=call.status,
              phone=call.phone, duration=call.duration, talk_seconds=call.talk_seconds,
              has_recording=bool(call.recording_url))
    if call.status == CallStatus.ANSWERED or call.direction == CallDirection.OUTBOUND:
        touch(call.lead)
    if (call.direction == CallDirection.OUTBOUND and call.status == CallStatus.ANSWERED
            and call.talk_seconds > AUTO_CLOSE_TALK_SECONDS):
        close_call_task(call.lead, call, now)
    if call.direction == CallDirection.INBOUND and call.status == CallStatus.MISSED:
        create_callback_task(call.lead, call, now)


AUTO_CLOSE_TALK_SECONDS = 10


def close_call_task(lead: Lead, call: Call, now: datetime) -> Task | None:
    """Kartochka TZ 9: suhbat bo'lgan chiquvchi qo'ng'iroq mas'ulning eng eski ochiq "Qo'ng'iroq"
    vazifasini bajarilgan deb belgilaydi (natija — qo'ng'iroq ma'lumoti)."""
    who = call.user or lead.responsible
    if who is None:
        return None
    task = (Task.objects.select_for_update()
            .filter(lead=lead, responsible=who, completed_at__isnull=True, task_type__name__iexact="Qo'ng'iroq")
            .order_by("due_at").first())
    if task is None:
        return None
    task.completed_at, task.completed_by = now, call.user
    task.result = f"Qo'ng'iroq qilindi: suhbat {call.talk_seconds} s (avtomatik)"
    task.save(update_fields=["completed_at", "completed_by", "result", "updated_at"])
    log_event(lead, EventKind.TASK_COMPLETED, call.user, task_id=task.id, text=task.text, result=task.result,
              auto=True, call_id=call.pk)
    return task


def _announce_incoming(call: Call) -> None:
    """Kiruvchi qo'ng'iroqda mijoz kartasini ochish uchun xabar (frontend lid havolasini ochadi)."""
    lead = call.lead
    target = call.user or lead.responsible or lead.office_manager
    if target is not None:
        notify(target, NotificationKind.INCOMING_CALL, f"Qo'ng'iroq: {lead_title(lead)}",
               f"Etap: {lead.stage.name}", lead=lead, key=f"call:{call.external_id}", dedupe_minutes=5)


def create_callback_task(lead: Lead, call: Call, now: datetime) -> Task | None:
    """Javobsiz kiruvchi qo'ng'iroq: mas'ulga 'qayta qo'ng'iroq' vazifasi. Ochiq qo'ng'iroq vazifasi bo'lsa
    yangisi qo'yilmaydi (mijoz ketma-ket 3 marta qo'ng'iroq qilsa 3 ta vazifa bo'lmasin)."""
    lead.refresh_from_db(fields=["responsible", "office_manager", "closed_at"])
    responsible = lead.responsible or lead.office_manager
    if responsible is None or not responsible.is_active:
        return None  # lid hali taqsimlanmagan — taqsimlashda qo'ng'iroq vazifasi baribir qo'yiladi
    task_type = TaskType.objects.filter(is_active=True, name__iexact="Qo'ng'iroq").first()
    open_task = Task.objects.filter(lead=lead, responsible=responsible, completed_at__isnull=True,
                                    task_type=task_type).order_by("due_at").first()
    title = f"Javobsiz qo'ng'iroq: {lead_title(lead)}"
    if open_task is not None:
        notify(responsible, NotificationKind.MISSED_CALL, title, "Ochiq qo'ng'iroq vazifasi bor.", lead=lead,
               key=f"missed:{lead.id}", dedupe_minutes=10)
        return None
    due = next_work_moment(now) + timedelta(minutes=CompanySettings.get().first_call_minutes)
    task = Task.objects.create(lead=lead, task_type=task_type, responsible=responsible, due_at=due,
                               text=CALLBACK_TEXT)
    log_event(lead, EventKind.TASK_CREATED, None, task_id=task.id, text=task.text, due_at=due.isoformat(),
              responsible={"id": responsible.id, "name": str(responsible)}, auto=True, call_id=call.pk)
    notify(responsible, NotificationKind.MISSED_CALL, title, "Qayta qo'ng'iroq vazifasi qo'yildi.", lead=lead,
           key=f"missed:{lead.id}", dedupe_minutes=10)
    return task


# ---------- ko'rinish va kartadan qo'ng'iroq ----------

def visible_calls(user: User):
    qs = Call.objects.select_related("user", "lead__contact")
    if user.is_rop:
        return qs
    return qs.filter(lead__in=visible_leads(user)) | qs.filter(user=user)


LIVE_MAX_AGE = timedelta(minutes=10)


def live_calls(user: User):
    """Xodimga hozir kelayotgan (jiringlayotgan yoki gaplashilayotgan) kiruvchi qo'ng'iroqlar — ekrandagi
    "kiruvchi qo'ng'iroq" oynasi uchun. Xodim ichki raqam bo'yicha aniqlanmagan bo'lsa — lid mas'uliga.
    Tugash voqeasi kelmay qolsa oyna osilib qolmasin: 10 daqiqadan eskisi ko'rsatilmaydi."""
    from django.db.models import Q

    target = Q(user=user) | Q(user__isnull=True, lead__responsible=user) | Q(
        user__isnull=True, lead__responsible__isnull=True, lead__office_manager=user)
    return (Call.objects.filter(target, direction=CallDirection.INBOUND, ended_at__isnull=True,
                                started_at__gte=timezone.now() - LIVE_MAX_AGE)
            .select_related("lead__contact", "lead__stage").order_by("-started_at")[:3])


def originate(user: User, lead: Lead, phone: str = "") -> str:
    """TZ 4: kartadan bir bosishda qo'ng'iroq. PBX avval xodimning ichki raqamini chaqiradi."""
    if not user.pbx_extension:
        raise ValidationError({"detail": "Sizga ichki raqam (onlinePBX) biriktirilmagan. ROP'ga murojaat qiling."})
    if not visible_leads(user).filter(pk=lead.pk).exists():
        raise PermissionDenied("Bu lid sizga biriktirilmagan.")
    phones = list(lead.contact.phones.order_by("-is_primary", "id").values_list("phone", flat=True))
    if phone:
        phone = clean_phone(phone)
        if phone not in phones:
            raise ValidationError({"phone": "Bu raqam mijozga tegishli emas."})
    elif phones:
        phone = phones[0]
    else:
        raise ValidationError({"phone": "Mijozda telefon raqami yo'q."})
    try:
        pbx.call_now(user.pbx_extension, phone)
    except pbx.PbxError as exc:
        log.warning("onlinePBX qo'ng'iroq xatosi: %s", exc)
        raise ValidationError({"detail": f"Qo'ng'iroq qilib bo'lmadi: {exc}"}) from exc
    return phone
