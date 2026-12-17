"""Avtomatika (TZ 7): lidni navbat bilan taqsimlash, eslatmalar, ROP'ga kechikish xabari."""
import logging
from datetime import datetime, timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Count, F, Q, QuerySet
from django.utils import timezone

from apps.accounts.models import Role, User
from apps.activity.models import Task
from apps.configurator.models import CompanySettings, Pipeline, Stage, StageKind, TaskType
from apps.crm.models import EventKind, Lead, LeadEvent
from apps.crm.services import log_event, touch

from .models import Notification, NotificationKind

log = logging.getLogger(__name__)


# ---------- bildirishnoma ----------

# Telegram'ga faqat shu turlar ketadi (15.12.2026 qaror: botda faqat ROP'ning kunlik hisoboti).
# Qolgan xabarlar tizim ichida (qo'ng'iroqcha) saqlanadi.
TELEGRAM_KINDS = frozenset({NotificationKind.DAILY_REPORT})


def notify(user: User, kind: str, title: str, text: str = "", *, lead: Lead | None = None, key: str = "",
           dedupe_minutes: int | None = None) -> Notification | None:
    """Tizim ichida saqlaydi. TELEGRAM_KINDS dagi tur bo'lsa va Telegram ulangan bo'lsa,
    tranzaksiyadan keyin fon vazifasi bilan Telegram'ga ham yuboradi.
    dedupe_minutes: shu vaqt ichida xuddi shu (kind, key) bo'lsa qayta yubormaydi."""
    if not user.is_active:
        return None
    if dedupe_minutes and key and Notification.objects.filter(
            user=user, kind=kind, key=key,
            created_at__gte=timezone.now() - timedelta(minutes=dedupe_minutes)).exists():
        return None
    n = Notification.objects.create(user=user, kind=kind, title=title[:200], text=text, lead=lead, key=key)
    if kind in TELEGRAM_KINDS and user.telegram_chat_id and settings.TELEGRAM_BOT_TOKEN:
        from .tasks import send_telegram

        transaction.on_commit(lambda: _safe_delay(send_telegram, n.id))
    return n


def _safe_delay(task, *args):
    try:
        task.delay(*args)
    except Exception:  # noqa: BLE001 — navbat ishlamasa ham asosiy amal buzilmasin
        log.exception("Fon vazifasini navbatga qo'yib bo'lmadi: %s", task.name)


def active_rops() -> QuerySet[User]:
    return User.objects.filter(role=Role.ROP, is_active=True)


def notify_rops(kind: str, title: str, text: str = "", **kw) -> None:
    for rop in active_rops():
        notify(rop, kind, title, text, **kw)


def lead_title(lead: Lead) -> str:
    name = lead.contact.full_name or "Ismsiz"
    phone = lead.contact.phones.filter(is_primary=True).values_list("phone", flat=True).first() or ""
    return f"{name} {phone}".strip()


# ---------- ish vaqti ----------

def is_work_time(now: datetime | None = None) -> bool:
    s = CompanySettings.get()
    local = timezone.localtime(now or timezone.now())
    return local.weekday() in (s.work_days or []) and s.work_start <= local.time() < s.work_end


def next_work_moment(now: datetime | None = None) -> datetime:
    """Hozir ish vaqti bo'lsa — hozir; aks holda keyingi ish kunining boshlanishi (kechasi qo'yilgan
    vazifa kechasi 'kechikdi' bo'lib ROP'ni bezovta qilmasin)."""
    s = CompanySettings.get()
    now = now or timezone.now()
    local = timezone.localtime(now)
    days = s.work_days or []
    if local.weekday() in days and s.work_start <= local.time() < s.work_end:
        return now
    for offset in range(8):
        day = local.date() + timedelta(days=offset)
        start = timezone.make_aware(datetime.combine(day, s.work_start), local.tzinfo)
        if day.weekday() in days and start > now:
            return start
    return now


# ---------- taqsimlash ----------

def new_leads_load() -> Count:
    """Operatorning hali ishlanmagan lidlari: har voronkaning birinchi ochiq etapidagi ochiq lidlar
    (hamma voronkalar bo'yicha — operatorning real yuklamasi). `order=0` ga tayanilmaydi."""
    first_ids = []
    for pipeline_id in Pipeline.objects.filter(is_active=True).values_list("id", flat=True):
        sid = (Stage.objects.filter(pipeline_id=pipeline_id, is_active=True, kind=StageKind.OPEN)
               .order_by("order", "id").values_list("id", flat=True).first())
        if sid:
            first_ids.append(sid)
    return Count("leads", filter=Q(leads__closed_at__isnull=True, leads__stage_id__in=first_ids))


def candidate_operators(pipeline_id: int | None = None) -> QuerySet[User]:
    """Lid oladigan operatorlar. Voronkaning jamoasi bo'lsa — faqat jamoa a'zolari, bo'lmasa — hamma operator."""
    qs = User.objects.filter(role=Role.OPERATOR, is_active=True, accepts_leads=True)
    if pipeline_id is not None:
        team = Pipeline.members.through.objects.filter(pipeline_id=pipeline_id).values("user_id")
        if team.exists():
            qs = qs.filter(id__in=team)
    return qs


def _pick_operator(pipeline_id: int | None = None) -> User | None:
    """Yuklama + navbat: eng kam 'yangi' (hali ishlanmagan) lidi bor operator; teng bo'lsa — eng uzoq vaqt
    lid olmagan. Nomzodlar qatori qulflanadi, shuning uchun bir vaqtda kelgan lidlar bir odamga yig'ilmaydi."""
    ids = list(candidate_operators(pipeline_id).select_for_update().order_by("id").values_list("id", flat=True))
    if not ids:
        return None
    return (User.objects.filter(id__in=ids).annotate(load=new_leads_load())
            .order_by("load", F("last_lead_assigned_at").asc(nulls_first=True), "id").first())


def _call_task_type() -> TaskType | None:
    return TaskType.objects.filter(is_active=True, name__iexact="Qo'ng'iroq").first()


@transaction.atomic
def can_take_leads(user: User | None) -> bool:
    """Integratsiyada belgilangan mas'ul hozir lid ola oladimi (faol operator, lid qabul qiladi)."""
    return bool(user and user.is_active and user.role == Role.OPERATOR and user.accepts_leads)


def assign_lead(lead: Lead, *, now: datetime | None = None, force: bool = False,
                operator: User | None = None) -> User | None:
    """Lidni operatorga beradi va 'N daqiqada qo'ng'iroq' vazifasini qo'yadi.
    `operator` berilsa — navbatsiz shu xodimga (integratsiya yo'nalishi), ish vaqtiga qaramay.
    Aks holda ish vaqtidan tashqarida (force=False) hech narsa qilmaydi — lid ertalab taqsimlanadi."""
    now = now or timezone.now()
    if operator is None and not force and not is_work_time(now):
        return None
    lead = Lead.objects.select_for_update().get(pk=lead.pk)
    if lead.responsible_id or lead.office_manager_id or lead.closed_at:
        return None
    if operator is None:
        operator = _pick_operator(lead.pipeline_id)
    if operator is None:
        return None
    lead.responsible = operator
    lead.save(update_fields=["responsible", "updated_at"])
    User.objects.filter(pk=operator.pk).update(last_lead_assigned_at=now)
    log_event(lead, EventKind.RESPONSIBLE_CHANGED, None, old=None, new={"id": operator.id, "name": str(operator)},
              auto=True)
    minutes = CompanySettings.get().first_call_minutes
    task = Task.objects.create(lead=lead, task_type=_call_task_type(), responsible=operator,
                               due_at=now + timedelta(minutes=minutes), text="Yangi lidga qo'ng'iroq qiling")
    log_event(lead, EventKind.TASK_CREATED, None, task_id=task.id, text=task.text, due_at=task.due_at.isoformat(),
              responsible={"id": operator.id, "name": str(operator)}, auto=True)
    touch(lead)
    source = lead.source.name if lead.source_id else "manba ko'rsatilmagan"
    notify(operator, NotificationKind.NEW_LEAD, f"Yangi lid: {lead_title(lead)}",
           f"Manba: {source}. {minutes} daqiqa ichida qo'ng'iroq qiling.", lead=lead, key=f"lead:{lead.id}")
    return operator


def unassigned_leads() -> QuerySet[Lead]:
    return Lead.objects.filter(responsible__isnull=True, office_manager__isnull=True, closed_at__isnull=True)


def distribute_waiting(now: datetime | None = None) -> int:
    """Ish vaqtida navbatda turgan (kechasi tushgan) lidlarni eskisidan boshlab taqsimlaydi."""
    now = now or timezone.now()
    if not is_work_time(now):
        return 0
    count = 0
    stuck: set[int] = set()  # operatori qolmagan voronkalar — ularning qolgan lidlarini sinab o'tirmaymiz
    for lead_id, pipeline_id in unassigned_leads().order_by("created_at").values_list("id", "pipeline_id")[:500]:
        if pipeline_id in stuck:
            continue
        if assign_lead(Lead(pk=lead_id), now=now) is None:
            stuck.add(pipeline_id)
            continue
        count += 1
    left = unassigned_leads().count()
    if left and stuck:
        notify_rops(NotificationKind.UNASSIGNED_LEADS, f"{left} ta lid taqsimlanmadi",
                    ("Ba'zi voronkalarda lid oladigan faol operator yo'q. "
                     "Voronka jamoasi va operatorlar sozlamasini tekshiring."),
                    key="no-operators", dedupe_minutes=60)
    return count


# ---------- crm hodisalari ----------

def on_intake(lead: Lead, created: bool, by: User | None) -> None:
    if lead.closed_at is None and not lead.responsible_id and not lead.office_manager_id:
        preferred = getattr(lead, "preferred_assignee", None) if created else None
        operator = assign_lead(lead, operator=preferred if can_take_leads(preferred) else None)
        if operator is not None:
            lead.responsible = operator  # chaqiruvchi (API javobi) yangi mas'ulni ko'rsin
        return
    if not created:
        for user in {u for u in (lead.responsible, lead.office_manager) if u is not None and u != by}:
            notify(user, NotificationKind.LEAD_RETURNED, f"Qayta murojaat: {lead_title(lead)}",
                   "Mijoz yana so'rov qoldirdi.", lead=lead, key=f"returned:{lead.id}", dedupe_minutes=10)


def on_event(event: LeadEvent) -> None:
    """crm voqealari lentasidan kerakli xodimlarga xabar."""
    lead, kind, data = event.lead, event.kind, event.data
    if kind == EventKind.MEETING_SCHEDULED and lead.office_manager and lead.office_manager != event.actor:
        notify(lead.office_manager, NotificationKind.MEETING_SCHEDULED, f"Yangi uchrashuv: {lead_title(lead)}",
               _fmt_dt(data.get("starts_at")), lead=lead)
    elif kind == EventKind.CANCEL_REQUESTED:
        what = "Bron" if data.get("deal") == "booking" else "Sotuv"
        notify_rops(NotificationKind.CANCEL_REQUESTED, f"{what}ni bekor qilish so'raldi: {lead_title(lead)}",
                    f"Sabab: {data.get('reason', '')}", lead=lead)
    elif kind == EventKind.BOOKING_EXPIRED:
        for user in {u for u in (lead.office_manager, lead.responsible) if u is not None}:
            notify(user, NotificationKind.BOOKING_EXPIRED, f"Bron muddati tugadi: {lead_title(lead)}",
                   f"{data.get('apartment', '')} yana sotuvda.", lead=lead)


def _fmt_dt(value) -> str:
    if not value:
        return ""
    dt = value if isinstance(value, datetime) else datetime.fromisoformat(str(value))
    return timezone.localtime(dt).strftime("%d.%m.%Y %H:%M")


# ---------- davriy tekshiruvlar (Celery beat) ----------

def remind_due_tasks(now: datetime | None = None) -> int:
    """Muddatiga N daqiqa qolgan vazifa bo'yicha mas'ulga bir marta eslatma."""
    now = now or timezone.now()
    horizon = now + timedelta(minutes=CompanySettings.get().task_reminder_minutes)
    count = 0
    with transaction.atomic():
        tasks = (Task.objects.select_for_update(skip_locked=True, of=("self",))
                 .select_related("lead__contact", "responsible")
                 .filter(completed_at__isnull=True, reminded_at__isnull=True, due_at__lte=horizon,
                         due_at__gte=now - timedelta(hours=1)))
        for task in tasks:
            notify(task.responsible, NotificationKind.TASK_REMINDER,
                   f"Vazifa {timezone.localtime(task.due_at):%H:%M} da: {lead_title(task.lead)}",
                   task.text, lead=task.lead, key=f"task:{task.id}")
            task.reminded_at = now
            task.save(update_fields=["reminded_at"])
            count += 1
    return count


def escalate_overdue_tasks(now: datetime | None = None) -> int:
    """TZ: 30 daqiqa kechiksa ROP'ga xabar. Har vazifa bo'yicha bir marta; mas'ulga ham eslatiladi."""
    now = now or timezone.now()
    minutes = CompanySettings.get().overdue_alert_minutes
    count = 0
    with transaction.atomic():
        tasks = (Task.objects.select_for_update(skip_locked=True, of=("self",))
                 .select_related("lead__contact", "responsible")
                 .filter(completed_at__isnull=True, escalated_at__isnull=True,
                         due_at__lte=now - timedelta(minutes=minutes)))
        for task in tasks:
            late = int((now - task.due_at).total_seconds() // 60)
            title = f"{task.responsible} vazifani {late} daqiqa kechiktirdi: {lead_title(task.lead)}"
            notify_rops(NotificationKind.TASK_OVERDUE, title, task.text, lead=task.lead, key=f"task:{task.id}")
            if task.responsible.role != Role.ROP:
                notify(task.responsible, NotificationKind.TASK_OVERDUE,
                       f"Vazifa kechikdi: {lead_title(task.lead)}", task.text, lead=task.lead,
                       key=f"task:{task.id}")
            task.escalated_at = now
            task.save(update_fields=["escalated_at"])
            count += 1
    return count


def remind_meetings(now: datetime | None = None) -> int:
    from apps.meetings.models import Meeting, MeetingStatus

    now = now or timezone.now()
    horizon = now + timedelta(minutes=CompanySettings.get().meeting_reminder_minutes)
    count = 0
    with transaction.atomic():
        meetings = (Meeting.objects.select_for_update(skip_locked=True, of=("self",))
                    .select_related("lead__contact", "lead__responsible", "office_manager")
                    .filter(status=MeetingStatus.SCHEDULED, reminded_at__isnull=True,
                            starts_at__gt=now, starts_at__lte=horizon))
        for m in meetings:
            title = f"Uchrashuv {timezone.localtime(m.starts_at):%H:%M} da: {lead_title(m.lead)}"
            for user in {u for u in (m.office_manager, m.lead.responsible) if u is not None}:
                notify(user, NotificationKind.MEETING_REMINDER, title, m.summary, lead=m.lead,
                       key=f"meeting:{m.id}")
            m.reminded_at = now
            m.save(update_fields=["reminded_at"])
            count += 1
    return count


def report_stale_leads(now: datetime | None = None) -> int:
    """TZ 7: 'N kun harakat yo'q → ROP'ga xabar'. Kuniga bitta umumiy xabar."""
    now = now or timezone.now()
    days = CompanySettings.get().stale_lead_days
    border = now - timedelta(days=days)
    stale = Lead.objects.filter(closed_at__isnull=True).filter(
        Q(last_activity_at__lt=border) | Q(last_activity_at__isnull=True, created_at__lt=border)).count()
    if stale:
        notify_rops(NotificationKind.STALE_LEADS, f"{stale} ta lidda {days} kundan beri harakat yo'q",
                    "Lidlar ro'yxatida 'Eski' filtrini oching.", key=f"stale:{timezone.localdate(now)}",
                    dedupe_minutes=24 * 60)
    return stale
