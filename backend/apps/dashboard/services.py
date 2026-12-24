"""Dashboard ko'rsatkichlari (TZ 5). Hamma hisob bazada (aggregate) — lidlar ro'yxati xotiraga olinmaydi.

Ikki xil son bor:
- davr soni — tanlangan davrda bo'lgan voqea (yaratilgan lid, qo'ng'iroq, sotuv);
- holat soni — hozirgi holat (ishdagi lidlar, muddati o'tgan vazifalar); davr filtriga bog'liq emas.
"""
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.db.models import (Avg, Count, DecimalField, DurationField, ExpressionWrapper, F, Max, OuterRef, Q, QuerySet,
                              Subquery, Sum)
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import Role, User
from apps.activity.models import Note, Task
from apps.activity.services import bucket_filter
from apps.configurator.models import Pipeline, StageKind
from apps.crm.models import EventKind, Lead, LeadEvent, Quality, StageHistory
from apps.crm.services import LeadState, annotate_state, default_pipeline, visible_leads
from apps.meetings.models import Meeting, MeetingStatus
from apps.realty.models import Booking, DealStatus, Sale
from apps.telephony.models import Call, CallDirection, CallStatus

from .models import SalesPlan

PERIODS = ("today", "yesterday", "week", "month", "custom")


@dataclass
class Scope:
    """Kim uchun va qaysi davr: dashboard'ning hamma bloklari shu bilan filtrlanadi."""

    viewer: User
    start: datetime
    end: datetime  # [start, end)
    date_from: date
    date_to: date
    user: User | None = None  # ROP tanlagan xodim yoki o'zi (operator/ofis)
    pipeline: Pipeline | None = None
    project_id: int | None = None

    def leads(self) -> QuerySet[Lead]:
        qs = visible_leads(self.viewer)
        if self.user is not None:
            qs = qs.filter(Q(responsible=self.user) | Q(office_manager=self.user))
        if self.pipeline is not None:
            qs = qs.filter(pipeline=self.pipeline)
        return qs

    def in_period(self, field: str) -> Q:
        return Q(**{f"{field}__gte": self.start, f"{field}__lt": self.end})


def _local_start(d: date) -> datetime:
    return timezone.make_aware(datetime.combine(d, time.min))


def resolve_period(period: str = "today", date_from: date | None = None, date_to: date | None = None
                   ) -> tuple[date, date]:
    today = timezone.localdate()
    if period == "today":
        return today, today
    if period == "yesterday":
        return today - timedelta(days=1), today - timedelta(days=1)
    if period == "week":
        return today - timedelta(days=today.weekday()), today
    if period == "month":
        return today.replace(day=1), today
    if period == "custom":
        if not date_from or not date_to:
            raise ValidationError({"date_from": "Ixtiyoriy davr uchun date_from va date_to kerak."})
        if date_from > date_to:
            raise ValidationError({"date_to": "Tugash sanasi boshlanishidan oldin bo'lmasin."})
        if (date_to - date_from).days > 366:
            raise ValidationError({"date_to": "Davr ko'pi bilan 1 yil."})
        return date_from, date_to
    raise ValidationError({"period": f"Mumkin bo'lgan qiymatlar: {', '.join(PERIODS)}"})


def build_scope(viewer: User, *, period: str = "today", date_from=None, date_to=None, user: User | None = None,
                pipeline: Pipeline | None = None, project_id: int | None = None) -> Scope:
    d1, d2 = resolve_period(period, date_from, date_to)
    if not viewer.is_rop:
        user = viewer  # operator va ofis menejeri faqat o'z ko'rsatkichini ko'radi
    return Scope(viewer=viewer, start=_local_start(d1), end=_local_start(d2 + timedelta(days=1)),
                 date_from=d1, date_to=d2, user=user, pipeline=pipeline, project_id=project_id)


def _pct(part, whole) -> float | None:
    return round(part * 100 / whole, 1) if whole else None


def _money(qs: QuerySet, field: str) -> dict[str, str]:
    """Valyuta bo'yicha alohida yig'indi — so'm va dollar qo'shilmaydi."""
    rows = qs.values("currency").annotate(total=Sum(field)).order_by("currency")
    return {r["currency"]: str(r["total"] or Decimal(0)) for r in rows}


# ---------- bloklar ----------

def leads_block(scope: Scope) -> dict:
    leads = scope.leads()
    created = leads.filter(scope.in_period("created_at"))
    states = Counter(annotate_state(leads.filter(closed_at__isnull=True)).values_list("state", flat=True))
    by_source = (created.values("source_id", "source__name").annotate(count=Count("id")).order_by("-count"))
    quality = Counter(created.exclude(quality="").values_list("quality", flat=True))
    return {
        "created": created.count(),
        "returned": leads.filter(scope.in_period("returned_at")).count(),
        "new": states.get(LeadState.NEW, 0),
        "in_work": states.get(LeadState.IN_WORK, 0),
        "stale": states.get(LeadState.STALE, 0),
        "waiting_return": states.get(LeadState.RETURNED, 0),
        "by_source": [{"source": r["source__name"] or "Ko'rsatilmagan", "source_id": r["source_id"],
                       "count": r["count"]} for r in by_source],
        "qualified": quality.get(Quality.QUALIFIED, 0),
        "unqualified": quality.get(Quality.UNQUALIFIED, 0),
    }


def tasks_block(scope: Scope) -> dict:
    tasks = Task.objects.filter(lead__in=scope.leads())
    if scope.user is not None:
        tasks = tasks.filter(responsible=scope.user)
    open_leads = annotate_state(scope.leads().filter(closed_at__isnull=True))
    return {
        "overdue": bucket_filter(tasks, "overdue").count(),
        "today": bucket_filter(tasks, "today").count(),
        "completed": tasks.filter(scope.in_period("completed_at")).count(),
        "leads_without_task": open_leads.filter(has_open_task=False).count(),
    }


def _calls(scope: Scope) -> QuerySet[Call]:
    calls = Call.objects.filter(scope.in_period("started_at"))
    if scope.pipeline is not None:
        calls = calls.filter(lead__pipeline=scope.pipeline)
    if scope.user is not None:
        calls = calls.filter(Q(user=scope.user) | Q(lead__in=scope.leads()))
    return calls


def first_response_seconds(scope: Scope) -> int | None:
    """Birinchi javob tezligi: lid yaratilgandan birinchi chiquvchi yoki gaplashilgan qo'ng'iroqqacha (o'rtacha)."""
    first_call = (Call.objects.filter(lead=OuterRef("pk"), started_at__gte=OuterRef("created_at"))
                  .filter(Q(direction=CallDirection.OUTBOUND) | Q(status=CallStatus.ANSWERED))
                  .order_by("started_at").values("started_at")[:1])
    avg = (scope.leads().filter(scope.in_period("created_at"))
           .annotate(first_call=Subquery(first_call)).filter(first_call__isnull=False)
           .aggregate(avg=Avg(ExpressionWrapper(F("first_call") - F("created_at"), output_field=DurationField()))))
    return int(avg["avg"].total_seconds()) if avg["avg"] is not None else None


def calls_block(scope: Scope) -> dict:
    calls = _calls(scope)
    agg = calls.aggregate(
        inbound=Count("id", filter=Q(direction=CallDirection.INBOUND)),
        outbound=Count("id", filter=Q(direction=CallDirection.OUTBOUND)),
        missed=Count("id", filter=Q(direction=CallDirection.INBOUND, status=CallStatus.MISSED)),
        answered=Count("id", filter=Q(status=CallStatus.ANSWERED)),
        talk=Sum("talk_seconds"),
    )
    talk = agg.pop("talk") or 0
    return {**agg, "talk_minutes": round(talk / 60), "first_response_seconds": first_response_seconds(scope)}


def compared_pipelines(scope: Scope) -> list[Pipeline]:
    """Voronka tanlanmagan va faol voronka bir nechta bo'lsa — taqqoslanadigan voronkalar, aks holda [].
    Nofaol voronka davrda lidi yoki ochiq lidi bo'lsagina qo'shiladi (jami boshqa bloklar bilan mos tursin)."""
    if scope.pipeline is not None or Pipeline.objects.filter(is_active=True).count() < 2:
        return []
    used = scope.leads().filter(scope.in_period("created_at") | Q(closed_at__isnull=True)).values("pipeline")
    return list(Pipeline.objects.filter(Q(is_active=True) | Q(pk__in=used)).order_by("-is_active", "order", "id"))


def pipelines_breakdown(scope: Scope, pipelines: list[Pipeline]) -> list[dict]:
    """Har voronka: ochiq lidlar va summasi (hozir), davrda kelgan lidlar va ulardan sotuvga yetgani."""
    leads = scope.leads()
    open_leads = leads.filter(closed_at__isnull=True)
    cohort = leads.filter(scope.in_period("created_at"))
    won = StageHistory.objects.filter(lead__in=cohort, to_stage__kind=StageKind.WON).values("lead__pipeline")
    counts = dict(open_leads.values("pipeline").annotate(n=Count("id")).values_list("pipeline", "n").order_by())
    came = dict(cohort.values("pipeline").annotate(n=Count("id")).values_list("pipeline", "n").order_by())
    sold = dict(won.annotate(n=Count("lead", distinct=True)).values_list("lead__pipeline", "n").order_by())
    amounts: dict[int, dict[str, str]] = {}
    for r in (open_leads.filter(amount__isnull=False).values("pipeline", "currency")
              .annotate(total=Sum("amount")).order_by("currency")):
        amounts.setdefault(r["pipeline"], {})[r["currency"]] = str(r["total"])
    return [{"pipeline": p.id, "name": p.name, "is_active": p.is_active, "open": counts.get(p.id, 0),
             "amount": amounts.get(p.id, {}), "cohort": came.get(p.id, 0), "won": sold.get(p.id, 0),
             "conversion": _pct(sold.get(p.id, 0), came.get(p.id, 0))} for p in pipelines]


def funnel_block(scope: Scope) -> dict:
    """Har etapdagi hozirgi son va summa; davrda yaratilgan lidlar qaysi etapgacha yetgani va konversiya;
    etapda o'rtacha necha kun turgani (davrda etapdan chiqqanlar bo'yicha).
    Voronka tanlanmasa va ular bir nechta bo'lsa etaplar qo'shilmaydi — o'rniga voronkalar kesimi (`pipelines`)."""
    compared = compared_pipelines(scope)
    if compared:
        return {"pipeline": None, "cohort": scope.leads().filter(scope.in_period("created_at")).count(),
                "stages": [], "pipelines": pipelines_breakdown(scope, compared)}
    pipeline = scope.pipeline or default_pipeline()
    leads = scope.leads().filter(pipeline=pipeline)
    stages = list(pipeline.stages.filter(is_active=True).order_by("order", "id"))
    current = {r["stage"]: r for r in leads.filter(closed_at__isnull=True).values("stage")
               .annotate(count=Count("id")).order_by()}
    amounts: dict[int, dict[str, str]] = {}
    for r in (leads.filter(closed_at__isnull=True, amount__isnull=False).values("stage", "currency")
              .annotate(total=Sum("amount")).order_by()):
        amounts.setdefault(r["stage"], {})[r["currency"]] = str(r["total"])

    # Har lid erishgan eng uzoq (yo'qotilmagan) etap — etap tashlab o'tilsa ham oldingilari 'o'tilgan' sanaladi.
    cohort = leads.filter(scope.in_period("created_at"))
    max_order = (StageHistory.objects.filter(lead__in=cohort).exclude(to_stage__kind=StageKind.LOST)
                 .values("lead").annotate(m=Max("to_stage__order")).values_list("m", flat=True))
    max_orders = list(max_order)
    avg_secs = dict(StageHistory.objects.filter(lead__in=leads, from_stage__isnull=False,
                                                seconds_in_previous__isnull=False)
                    .filter(scope.in_period("changed_at")).values("from_stage")
                    .annotate(a=Avg("seconds_in_previous")).values_list("from_stage", "a").order_by())
    lost_counts = dict(leads.filter(scope.in_period("closed_at"), stage__kind=StageKind.LOST)
                       .values("stage").annotate(c=Count("id")).values_list("stage", "c").order_by())

    rows, prev_reached = [], None
    for st in stages:
        row = {"stage": st.id, "name": st.name, "kind": st.kind, "color": st.color,
               "count": current.get(st.id, {}).get("count", 0), "amount": amounts.get(st.id, {}),
               "avg_days": round(avg_secs[st.id] / 86400, 1) if avg_secs.get(st.id) is not None else None}
        if st.kind == StageKind.LOST:
            row.update(count=lost_counts.get(st.id, 0), reached=None, conversion=None)
        else:
            reached = sum(1 for m in max_orders if m is not None and m >= st.order)
            row.update(reached=reached, conversion=_pct(reached, prev_reached) if prev_reached is not None else None)
            prev_reached = reached
        rows.append(row)
    return {"pipeline": pipeline.id, "cohort": cohort.count(), "stages": rows, "pipelines": []}


def _deals(model, scope: Scope) -> QuerySet:
    qs = model.objects.filter(lead__in=scope.leads())
    if scope.project_id:
        qs = qs.filter(apartment__building__project_id=scope.project_id)
    return qs


def plan_for(scope: Scope) -> SalesPlan | None:
    """Davr bitta oy ichida bo'lsa — o'sha oyning rejasi (xodim tanlangan bo'lsa uniki, aks holda umumiy).
    Reja voronkalarga bo'linmaydi: voronka tanlansa bitta voronka fakti butun reja bilan solishtirilmasin."""
    if scope.pipeline is not None:
        return None
    if (scope.date_from.year, scope.date_from.month) != (scope.date_to.year, scope.date_to.month):
        return None
    return SalesPlan.objects.filter(month=scope.date_from.replace(day=1), user=scope.user).first()


def sales_block(scope: Scope) -> dict:
    meetings = Meeting.objects.filter(lead__in=scope.leads())
    sales = _deals(Sale, scope).filter(scope.in_period("created_at")).exclude(status=DealStatus.CANCELLED)
    fact = {
        "meetings_booked": meetings.filter(scope.in_period("created_at")).count(),
        "meetings_held": meetings.filter(scope.in_period("starts_at"), status=MeetingStatus.ARRIVED).count(),
        "no_show": meetings.filter(scope.in_period("starts_at"), status=MeetingStatus.NO_SHOW).count(),
        "bookings": _deals(Booking, scope).filter(scope.in_period("created_at")).count(),
        "sales": sales.count(),
        "sold_area": str(sales.aggregate(a=Sum("apartment__area"))["a"] or Decimal(0)),
        "revenue": _money(sales, "price"),
    }
    plan = plan_for(scope)
    fact["plan"] = None if plan is None else {
        "meetings": plan.meetings, "sales": plan.sales, "revenue": str(plan.revenue), "currency": plan.currency,
        "meetings_pct": _pct(fact["meetings_held"], plan.meetings),
        "sales_pct": _pct(fact["sales"], plan.sales),
        "revenue_pct": _pct(Decimal(fact["revenue"].get(plan.currency, "0")), plan.revenue),
    }
    return fact


def finance_block(scope: Scope) -> dict:
    """TZ 5 'Moliya': davrda tushgan (tasdiqlangan) pul, davrda kutilgan to'lovlar va muddati o'tgan qarz
    (hozirgi holat). Hammasi valyuta bo'yicha alohida."""
    from apps.contracts.models import Contract, ContractStatus, Payment, PaymentStatus, ScheduleItem

    contracts = Contract.objects.filter(lead__in=scope.leads())
    if scope.project_id:
        contracts = contracts.filter(sale__apartment__building__project_id=scope.project_id)
    received = Payment.objects.filter(contract__in=contracts, status=PaymentStatus.APPROVED,
                                      paid_at__gte=scope.date_from, paid_at__lte=scope.date_to)
    open_items = ScheduleItem.objects.filter(contract__in=contracts.filter(status=ContractStatus.SIGNED),
                                             paid_amount__lt=F("amount"))
    remaining = ExpressionWrapper(F("amount") - F("paid_amount"), output_field=DecimalField())

    def by_currency(qs) -> dict[str, str]:
        rows = qs.values("contract__currency").annotate(t=Sum(remaining)).order_by("contract__currency")
        return {r["contract__currency"]: str(r["t"]) for r in rows}

    today = timezone.localdate()
    overdue = open_items.filter(due_date__lt=today)
    return {
        "contracts_signed": contracts.filter(signed_at__gte=scope.start, signed_at__lt=scope.end).count(),
        "received": _money(received, "amount"),
        "expected": by_currency(open_items.filter(due_date__gte=scope.date_from, due_date__lte=scope.date_to)),
        "overdue": by_currency(overdue),
        "debtors": overdue.values("contract").distinct().count(),
        "pending_approval": Payment.objects.filter(contract__in=contracts, status=PaymentStatus.PENDING).count(),
    }


def losses_block(scope: Scope) -> dict:
    lost = scope.leads().filter(scope.in_period("closed_at"), stage__kind=StageKind.LOST)
    by_reason = lost.values("loss_reason_id", "loss_reason__name").annotate(count=Count("id")).order_by("-count")
    from_stage = (StageHistory.objects.filter(lead__in=scope.leads(), to_stage__kind=StageKind.LOST)
                  .filter(scope.in_period("changed_at")).values("from_stage__name")
                  .annotate(count=Count("id")).order_by("-count"))
    return {
        "total": lost.count(),
        "by_reason": [{"reason_id": r["loss_reason_id"], "reason": r["loss_reason__name"] or "Ko'rsatilmagan",
                       "count": r["count"]} for r in by_reason],
        "by_stage": [{"stage": r["from_stage__name"] or "—", "count": r["count"]} for r in from_stage],
    }


def dashboard(scope: Scope) -> dict:
    return {
        "period": {"from": scope.date_from, "to": scope.date_to},
        "user": scope.user.id if scope.user else None,
        "leads": leads_block(scope),
        "tasks": tasks_block(scope),
        "calls": calls_block(scope),
        "funnel": funnel_block(scope),
        "sales": sales_block(scope),
        "finance": finance_block(scope),
        "losses": losses_block(scope),
    }


# ---------- xodimlar reytingi ----------

def staff_rating(scope: Scope) -> list[dict]:
    """TZ 5 'Xodimlar': qo'ng'iroq, uchrashuv, sotuv, konversiya, reja bajarilishi.
    Voronka tanlansa hamma son shu voronka lidlari bo'yicha, reja ko'rsatilmaydi (u voronkalarga bo'linmaydi)."""
    of_lead = Q(lead__pipeline=scope.pipeline) if scope.pipeline is not None else Q()
    users = User.objects.filter(is_active=True, role__in=[Role.OPERATOR, Role.OFFICE_MANAGER])
    if scope.user is not None:
        users = users.filter(pk=scope.user.pk)
    month = scope.date_from.replace(day=1) if scope.date_from.month == scope.date_to.month else None
    if scope.pipeline is not None:
        month = None
    plans = {p.user_id: p for p in SalesPlan.objects.filter(month=month, user__in=users)} if month else {}
    period = Q(created_at__gte=scope.start, created_at__lt=scope.end)
    call_period = Q(started_at__gte=scope.start, started_at__lt=scope.end)
    rows = []
    for u in users.order_by("role", "first_name", "id"):
        owner = Q(office_manager=u) if u.role == Role.OFFICE_MANAGER else Q(responsible=u)
        leads = Lead.objects.filter(owner)
        if scope.pipeline is not None:
            leads = leads.filter(pipeline=scope.pipeline)
        calls = Call.objects.filter(of_lead, call_period, user=u).aggregate(
            outbound=Count("id", filter=Q(direction=CallDirection.OUTBOUND)),
            answered=Count("id", filter=Q(status=CallStatus.ANSWERED)),
            talk=Sum("talk_seconds"))
        if u.role == Role.OFFICE_MANAGER:
            meetings = Meeting.objects.filter(of_lead, office_manager=u, starts_at__gte=scope.start,
                                              starts_at__lt=scope.end, status=MeetingStatus.ARRIVED).count()
        else:
            meetings = (Meeting.objects.filter(of_lead, period, booked_by=u)
                        .exclude(status=MeetingStatus.CANCELLED).count())
        new_leads = leads.filter(period).count()
        sales = Sale.objects.filter(period, lead__in=leads).exclude(status=DealStatus.CANCELLED)
        sales_count = sales.count()
        plan = plans.get(u.id)
        rows.append({
            "user": u.id, "name": str(u), "role": u.role,
            "leads": new_leads,
            "calls_outbound": calls["outbound"], "calls_answered": calls["answered"],
            "talk_minutes": round((calls["talk"] or 0) / 60),
            "meetings": meetings,
            "bookings": Booking.objects.filter(period, lead__in=leads).count(),
            "sales": sales_count,
            "revenue": _money(sales, "price"),
            "conversion": _pct(sales_count, new_leads),
            "overdue_tasks": bucket_filter(Task.objects.filter(of_lead, responsible=u), "overdue").count(),
            "plan_sales": plan.sales if plan else None,
            "plan_pct": _pct(sales_count, plan.sales) if plan else None,
        })
    rows.sort(key=lambda r: (-r["sales"], -r["meetings"], -r["calls_answered"]))
    return rows


# ---------- kunlik hisobot (Telegram) ----------

# Pul sotuv yozuvidan (Sale) — Ish stolidagi "Tushum" bilan bir xil ta'rif (DECISIONS, 15.12.2026).
# Qo'shimcha: shu kuni tasdiqlangan to'lovlar (shartnoma bo'yicha) usullari bilan.
MAIN_METHODS = ("payme", "click")
METHOD_LABELS = {"payme": "Payme", "click": "Click", "other": "Boshqa"}


def _amount(value: Decimal, currency: str) -> str:
    text = f"{int(value):,}".replace(",", " ")
    return f"{text} so'm" if currency == "UZS" else f"${text}"


def day_income(start: datetime, end: datetime) -> list[tuple[set[int], str, Decimal]]:
    """Kun davomidagi sotuvlar (bekor qilinmagan): (lid egalari — mas'ul va ofis menejeri, valyuta, narx)."""
    sales = (Sale.objects.filter(created_at__gte=start, created_at__lt=end).exclude(status=DealStatus.CANCELLED)
             .values_list("lead__responsible_id", "lead__office_manager_id", "currency", "price"))
    return [({u for u in (resp, office) if u}, cur, price) for resp, office, cur, price in sales]


def day_payments(day: date) -> list[tuple[set[int], str, str, Decimal]]:
    """Shu sanada to'langan va tasdiqlangan to'lovlar: (lid egalari, usul, valyuta, summa)."""
    from apps.contracts.models import Payment, PaymentStatus

    rows = (Payment.objects.filter(paid_at=day, status=PaymentStatus.APPROVED)
            .values_list("contract__lead__responsible_id", "contract__lead__office_manager_id", "method",
                         "currency", "amount"))
    return [({u for u in (resp, office) if u}, m if m in MAIN_METHODS else "other", cur, amount)
            for resp, office, m, cur, amount in rows]


def _income_line(rows) -> str:
    """rows: (egalar, valyuta, summa). Valyutalar alohida: "3 000 000 so'm, $1 200"."""
    totals = Counter()
    for _, cur, amount in rows:
        totals[cur] += amount
    return ", ".join(_amount(totals[c], c) for c in ("UZS", "USD") if totals[c]) or "0 so'm"


def _payments_line(rows) -> str:
    total = _income_line([(o, cur, amount) for o, _, cur, amount in rows])
    by_method = Counter()
    for _, m, cur, amount in rows:
        by_method[(m, cur)] += amount
    parts = [f"{METHOD_LABELS[m]} {_amount(by_method[(m, c)], c)}"
             for m in (*MAIN_METHODS, "other") for c in ("UZS", "USD") if by_method[(m, c)]]
    return total + (" (" + ", ".join(parts) + ")" if parts else "")


def _staff_day(u: User, start: datetime, end: datetime, income: list | None = None,
               payments: list | None = None) -> list[str]:
    """Bitta xodimning kun davomidagi ishi — faqat noldan farqli qatorlar."""
    period = Q(created_at__gte=start, created_at__lt=end)
    events = LeadEvent.objects.filter(period, actor=u)
    worked = set(events.values_list("lead_id", flat=True))
    calls = Call.objects.filter(started_at__gte=start, started_at__lt=end, user=u)
    worked |= set(calls.exclude(lead=None).values_list("lead_id", flat=True))
    call = calls.aggregate(total=Count("id"), answered=Count("id", filter=Q(status=CallStatus.ANSWERED)),
                           talk=Sum("talk_seconds"))
    moves = Counter((e.get("new") or {}).get("name", "?") for e in
                    events.filter(kind=EventKind.STAGE_CHANGED).values_list("data", flat=True))
    owner = Q(office_manager=u) if u.role == Role.OFFICE_MANAGER else Q(responsible=u)
    new_leads = Lead.objects.filter(period, owner).count()
    notes = Note.objects.filter(period, author=u).count()
    done = Task.objects.filter(completed_by=u, completed_at__gte=start, completed_at__lt=end).count()
    overdue = bucket_filter(Task.objects.filter(responsible=u), "overdue").count()
    meetings = Meeting.objects.filter(period, booked_by=u).exclude(status=MeetingStatus.CANCELLED).count()
    sales = Sale.objects.filter(period, lead__in=Lead.objects.filter(owner)).exclude(
        status=DealStatus.CANCELLED).count()

    lines = []
    if worked:
        lines.append(f"Mijozlar bilan ishladi: {len(worked)}")
    if call["total"]:
        lines.append(f"Qo'ng'iroqlar: {call['total']}, gaplashdi {call['answered']} "
                     f"({round((call['talk'] or 0) / 60)} daq)")
    if new_leads:
        lines.append(f"Yangi lidlar: {new_leads}")
    if moves:
        lines.append(f"Etapga o'tkazdi: {sum(moves.values())} ("
                     + ", ".join(f"{name} {n}" for name, n in moves.most_common()) + ")")
    if notes:
        lines.append(f"Izohlar: {notes}")
    if done or overdue:
        lines.append(f"Vazifalar: {done} bajarildi" + (f", {overdue} muddati o'tgan" if overdue else ""))
    if meetings or sales:
        lines.append(f"Uchrashuv: {meetings}, sotuv: {sales}")
    mine = [r for r in income or [] if u.id in r[0]]
    if mine:
        lines.append("Tushum: " + _income_line(mine))
    paid = [r for r in payments or [] if u.id in r[0]]
    if paid:
        lines.append("To'lovlar: " + _payments_line(paid))
    return lines


def daily_report_text(day: date | None = None) -> str:
    """ROP uchun: har operator va ofis menejeri kun davomida nima qilgani. Qisqa, faqat bor ish."""
    day = day or timezone.localdate()
    start, end = _local_start(day), _local_start(day + timedelta(days=1))
    total = Lead.objects.filter(created_at__gte=start, created_at__lt=end).count()
    income, payments = day_income(start, end), day_payments(day)
    head = f"Kunlik hisobot — {day:%d.%m.%Y}\nBugun tushgan lidlar: {total}\nJami tushum: " + _income_line(income)
    if payments:
        head += "\nTasdiqlangan to'lovlar: " + _payments_line(payments)
    blocks = [head]
    staff = User.objects.filter(is_active=True, role__in=[Role.OPERATOR, Role.OFFICE_MANAGER])
    for u in staff.order_by("role", "first_name", "id"):
        lines = _staff_day(u, start, end, income, payments) or ["Bugun faoliyat yo'q"]
        blocks.append(f"👤 {u}\n" + "\n".join(f"• {line}" for line in lines))
    return "\n\n".join(blocks)
