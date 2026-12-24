"""Hisobotlar (TZ 5, ROADMAP B). Faqat ROP uchun.

Dashboard bilan bir xil `Scope` (davr, xodim, voronka, loyiha) va bir xil ta'riflar ishlatiladi — hisobotdagi
umumiy raqamlar dashboard raqamlari bilan mos tushadi (testlarda tekshiriladi).

Valyuta: so'm va dollar hech qachon qo'shilmaydi — har pul ko'rsatkichi `{valyuta: summa}` ko'rinishida.
Kurs bo'yicha qayta hisob yo'q (DECISIONS: Q5 hal bo'lguncha).
"""
import calendar
from collections import Counter, defaultdict
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from statistics import median

from django.db.models import (Case, Count, DecimalField, Exists, ExpressionWrapper, F, Max, Min, OuterRef, Q, QuerySet,
                              Sum, Value, When)
from django.db.models.functions import TruncMonth
from django.utils import timezone

from apps.configurator.models import NUMERIC_TYPES, CustomField, FieldType, Pipeline, ReferenceItem, StageKind
from apps.crm.models import Lead, Quality, StageHistory
from apps.crm.services import default_pipeline
from apps.dashboard.models import SalesPlan
from apps.dashboard.services import Scope, _pct, compared_pipelines, finance_block, losses_block, staff_rating
from apps.meetings.models import Meeting, MeetingStatus
from apps.realty.models import DealStatus, Sale

from .models import AdSpend

CENT = Decimal("0.01")
NOT_SET = "Ko'rsatilmagan"


def _q(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def _money_str(d: dict[str, Decimal]) -> dict[str, str]:
    return {c: str(_q(v)) for c, v in sorted(d.items())}


def _cohort(scope: Scope) -> QuerySet[Lead]:
    """Davrda yaratilgan lidlar — dashboard'dagi `leads.created` bilan bir xil to'plam."""
    return scope.leads().filter(scope.in_period("created_at"))


def _active_sales() -> QuerySet[Sale]:
    return Sale.objects.exclude(status=DealStatus.CANCELLED)


# ---------- marketing ----------

def spend_in_period(d1: date, d2: date, *, by_campaign: bool) -> dict[tuple, dict[str, Decimal]]:
    """Davrga to'g'ri keladigan reklama xarajati. Oy qisman qamralsa — kunlar ulushi:
    1–15-iyun davri iyun xarajatining 15/30 qismini oladi. To'liq oylar uchun aniq summa."""
    result: dict[tuple, dict[str, Decimal]] = defaultdict(lambda: defaultdict(Decimal))
    for row in AdSpend.objects.filter(month__gte=d1.replace(day=1), month__lte=d2):
        days = calendar.monthrange(row.month.year, row.month.month)[1]
        month_end = row.month.replace(day=days)
        overlap = (min(d2, month_end) - max(d1, row.month)).days + 1
        if overlap <= 0:
            continue
        key = (row.source_id, row.campaign) if by_campaign else (row.source_id,)
        result[key][row.currency] += row.amount * overlap / days
    return result


def _per(spend: dict[str, Decimal], count: int) -> dict[str, str]:
    return {c: str(_q(v / count)) for c, v in sorted(spend.items())} if count else {}


def marketing(scope: Scope, group_by: str = "source") -> dict:
    """Manba (yoki manba + kampaniya) bo'yicha: davrda kelgan lidlar keyin nimaga aylangani (kogorta) va
    reklama xarajati bilan lid / sifatli lid / uchrashuv / sotuv narxi.
    Xodim yoki voronka tanlangan bo'lsa xarajat ko'rsatilmaydi — u xodim va voronkalarga bo'linmaydi."""
    with_spend = scope.user is None and scope.pipeline is None
    by_campaign = group_by == "campaign"
    keys = ["source", "campaign"] if by_campaign else ["source"]
    cohort = _cohort(scope).annotate(
        had_meeting=Exists(Meeting.objects.filter(lead=OuterRef("pk"), status=MeetingStatus.ARRIVED)))
    rows: dict[tuple, dict] = {}

    def row(key: tuple) -> dict:
        if key not in rows:
            rows[key] = {"leads": 0, "qualified": 0, "unqualified": 0, "meetings": 0, "sales": 0,
                         "revenue": defaultdict(Decimal), "spend": {}}
        return rows[key]

    for r in cohort.values(*keys).annotate(
            leads=Count("id"),
            qualified=Count("id", filter=Q(quality=Quality.QUALIFIED)),
            unqualified=Count("id", filter=Q(quality=Quality.UNQUALIFIED)),
            meetings=Count("id", filter=Q(had_meeting=True))).order_by():
        row(tuple(r[k] for k in keys)).update(leads=r["leads"], qualified=r["qualified"],
                                              unqualified=r["unqualified"], meetings=r["meetings"])

    sale_keys = [f"lead__{k}" for k in keys]
    for r in (_active_sales().filter(lead__in=_cohort(scope)).values(*sale_keys, "currency")
              .annotate(n=Count("id"), total=Sum("price")).order_by()):
        target = row(tuple(r[k] for k in sale_keys))
        target["sales"] += r["n"]
        target["revenue"][r["currency"]] += r["total"]

    if with_spend:
        for key, money in spend_in_period(scope.date_from, scope.date_to, by_campaign=by_campaign).items():
            row(key)["spend"] = money

    names = dict(ReferenceItem.objects.filter(pk__in=[k[0] for k in rows if k[0]]).values_list("id", "name"))
    total = {"leads": 0, "qualified": 0, "unqualified": 0, "meetings": 0, "sales": 0,
             "revenue": defaultdict(Decimal), "spend": defaultdict(Decimal)}
    out = []
    for key, r in rows.items():
        for f in ("leads", "qualified", "unqualified", "meetings", "sales"):
            total[f] += r[f]
        for c, v in r["revenue"].items():
            total["revenue"][c] += v
        for c, v in r["spend"].items():
            total["spend"][c] += v
        out.append({"source_id": key[0], "source": names.get(key[0], NOT_SET),
                    "campaign": key[1] if by_campaign else None, **_marketing_numbers(r)})
    out.sort(key=lambda x: (-x["leads"], x["source"], x["campaign"] or ""))
    return {"period": {"from": scope.date_from, "to": scope.date_to}, "group_by": group_by,
            "spend_included": with_spend, "rows": out, "total": _marketing_numbers(total)}


def _marketing_numbers(r: dict) -> dict:
    spend = r["spend"]
    return {
        "leads": r["leads"], "qualified": r["qualified"], "unqualified": r["unqualified"],
        "meetings": r["meetings"], "sales": r["sales"],
        "conversion": _pct(r["sales"], r["leads"]),
        "revenue": _money_str(r["revenue"]),
        "spend": _money_str(spend),
        "cost_per_lead": _per(spend, r["leads"]),
        "cost_per_qualified": _per(spend, r["qualified"]),
        "cost_per_meeting": _per(spend, r["meetings"]),
        "cost_per_sale": _per(spend, r["sales"]),
    }


# ---------- mijoz portreti ----------

PORTRAIT_FIELD_TYPES = (FieldType.SELECT, FieldType.MULTISELECT, FieldType.CHECKBOX, *NUMERIC_TYPES)


def _number(value) -> Decimal | None:
    if isinstance(value, bool) or value in (None, ""):
        return None
    try:
        return Decimal(str(value).replace(" ", "").replace(",", "."))
    except ArithmeticError:
        return None


def _counts(counter: Counter) -> list[dict]:
    return [{"label": str(k), "count": v} for k, v in sorted(counter.items(), key=lambda kv: (-kv[1], str(kv[0])))]


def portrait(scope: Scope, basis: str = "leads") -> dict:
    """Kim keladi / kim sotib oladi: manba, qo'shimcha maydonlar (ro'yxat, belgi, son) bo'yicha taqsimot.
    basis=leads — davrda kelgan lidlar; basis=buyers — davrda sotib olganlar (bekor qilinmagan sotuv),
    ular uchun kvartira xona soni, maydoni va narxi ham."""
    if basis == "buyers":
        sales = _active_sales().filter(scope.in_period("created_at"), lead__in=scope.leads())
        if scope.project_id:
            sales = sales.filter(apartment__building__project_id=scope.project_id)
        leads = Lead.objects.filter(pk__in=sales.values("lead"))
    else:
        sales = None
        leads = _cohort(scope)

    fields = list(CustomField.objects.filter(is_active=True, field_type__in=PORTRAIT_FIELD_TYPES)
                  .order_by("order", "id"))
    choice_counts = {f.code: Counter() for f in fields if f.field_type not in NUMERIC_TYPES}
    numbers: dict[str, list[Decimal]] = {f.code: [] for f in fields if f.field_type in NUMERIC_TYPES}
    filled = Counter()
    total = 0
    for data in leads.values_list("custom_data", flat=True).iterator(chunk_size=2000):
        total += 1
        data = data or {}
        for f in fields:
            value = data.get(f.code)
            if f.field_type in NUMERIC_TYPES:
                n = _number(value)
                if n is not None:
                    numbers[f.code].append(n)
                    filled[f.code] += 1
            elif f.field_type == FieldType.CHECKBOX:
                if value is not None:
                    choice_counts[f.code]["Ha" if value else "Yo'q"] += 1
                    filled[f.code] += 1
            elif f.field_type == FieldType.MULTISELECT:
                values = [v for v in (value or []) if v not in (None, "")] if isinstance(value, list) else []
                choice_counts[f.code].update(str(v) for v in values)
                filled[f.code] += bool(values)
            elif value not in (None, ""):
                choice_counts[f.code][str(value)] += 1
                filled[f.code] += 1

    out_fields = []
    for f in fields:
        item = {"field": f.id, "code": f.code, "name": f.name, "field_type": f.field_type,
                "filled": filled[f.code], "empty": total - filled[f.code], "values": [], "stats": None}
        if f.field_type in NUMERIC_TYPES:
            nums = numbers[f.code]
            if nums:
                item["stats"] = {"min": str(min(nums)), "max": str(max(nums)),
                                 "avg": str(_q(sum(nums) / len(nums))), "median": str(_q(Decimal(median(nums))))}
        else:
            item["values"] = _counts(choice_counts[f.code])
        out_fields.append(item)

    by_source = Counter(dict(((r["source__name"] or NOT_SET), r["n"]) for r in
                             leads.values("source__name").annotate(n=Count("id")).order_by()))
    result = {"period": {"from": scope.date_from, "to": scope.date_to}, "basis": basis, "count": total,
              "by_source": _counts(by_source), "fields": out_fields, "apartments": None}
    if sales is not None:
        sales = sales.filter(apartment__isnull=False)  # portret kvartira kesimi — mahsulot sotuvlari kirmaydi
        rooms = Counter({f"{r['apartment__rooms']} xona": r["n"] for r in
                         sales.values("apartment__rooms").annotate(n=Count("id")).order_by()})
        agg = sales.aggregate(area=Sum("apartment__area"), n=Count("id"))
        avg_price = {r["currency"]: str(_q(r["total"] / r["n"])) for r in
                     sales.values("currency").annotate(total=Sum("price"), n=Count("id")).order_by("currency")}
        result["apartments"] = {
            "sales": agg["n"], "by_rooms": _counts(rooms),
            "avg_area": str(_q(agg["area"] / agg["n"])) if agg["n"] else None,
            "avg_price": avg_price,
        }
    return result


# ---------- yo'qotishlar ----------

def losses(scope: Scope) -> dict:
    """Dashboard'dagi yo'qotish bloki + xodim va manba kesimi, sabab × etap jadvali."""
    base = losses_block(scope)
    lost = scope.leads().filter(scope.in_period("closed_at"), stage__kind=StageKind.LOST)
    by_user = (lost.values("responsible", "responsible__first_name", "responsible__last_name",
                           "responsible__username").annotate(count=Count("id")).order_by("-count"))
    by_source = lost.values("source_id", "source__name").annotate(count=Count("id")).order_by("-count")
    matrix = (StageHistory.objects.filter(lead__in=scope.leads(), to_stage__kind=StageKind.LOST)
              .filter(scope.in_period("changed_at"))
              .values("from_stage__name", "lead__loss_reason__name").annotate(count=Count("id"))
              .order_by("-count"))

    def user_name(r) -> str:
        if r["responsible"] is None:
            return "Biriktirilmagan"
        return f"{r['responsible__first_name']} {r['responsible__last_name']}".strip() or r["responsible__username"]

    return {
        "period": {"from": scope.date_from, "to": scope.date_to},
        **base,
        "by_user": [{"user": r["responsible"], "name": user_name(r), "count": r["count"]} for r in by_user],
        "by_source": [{"source_id": r["source_id"], "source": r["source__name"] or NOT_SET, "count": r["count"]}
                      for r in by_source],
        "matrix": [{"stage": r["from_stage__name"] or "—", "reason": r["lead__loss_reason__name"] or NOT_SET,
                    "count": r["count"]} for r in matrix],
    }


# ---------- moliya ----------

AGING_BUCKETS = (("1-30", 1, 30), ("31-60", 31, 60), ("60+", 61, None))


def finance(scope: Scope) -> dict:
    """Dashboard'dagi moliya bloki (`summary`) + oylar va to'lov usuli bo'yicha tushum, qarzdorlik yoshi
    (muddati o'tgan kun: 1–30, 31–60, 60+) va qarzdor shartnomalar ro'yxati. Hammasi valyuta bo'yicha alohida."""
    from apps.contracts.models import Contract, ContractStatus, Payment, PaymentStatus, ScheduleItem

    contracts = Contract.objects.filter(lead__in=scope.leads())
    if scope.project_id:
        contracts = contracts.filter(sale__apartment__building__project_id=scope.project_id)
    received = Payment.objects.filter(contract__in=contracts, status=PaymentStatus.APPROVED,
                                      paid_at__gte=scope.date_from, paid_at__lte=scope.date_to)
    by_month = [{"month": r["m"], "currency": r["currency"], "amount": str(r["total"])} for r in
                received.annotate(m=TruncMonth("paid_at")).values("m", "currency")
                .annotate(total=Sum("amount")).order_by("m", "currency")]
    by_method = [{"method": r["method"], "currency": r["currency"], "amount": str(r["total"])} for r in
                 received.values("method", "currency").annotate(total=Sum("amount")).order_by("method", "currency")]

    today = timezone.localdate()
    remaining = ExpressionWrapper(F("amount") - F("paid_amount"), output_field=DecimalField())
    overdue = ScheduleItem.objects.filter(contract__in=contracts.filter(status=ContractStatus.SIGNED),
                                          paid_amount__lt=F("amount"), due_date__lt=today)
    bucket = Case(*[When(due_date__lte=today - timedelta(days=lo),
                         **({"due_date__gte": today - timedelta(days=hi)} if hi else {}), then=Value(name))
                    for name, lo, hi in AGING_BUCKETS])
    aging = {name: {} for name, _, _ in AGING_BUCKETS}
    for r in (overdue.annotate(bucket=bucket).values("bucket", "contract__currency")
              .annotate(total=Sum(remaining)).order_by()):
        aging[r["bucket"]][r["contract__currency"]] = str(r["total"])

    debtors = []
    for r in (overdue.values("contract", "contract__number", "contract__client_name", "contract__lead",
                             "contract__currency", "contract__lead__office_manager__first_name",
                             "contract__lead__office_manager__last_name")
              .annotate(debt=Sum(remaining), oldest=Min("due_date"), items=Count("id")).order_by("oldest")):
        manager = f"{r['contract__lead__office_manager__first_name'] or ''} " \
                  f"{r['contract__lead__office_manager__last_name'] or ''}".strip()
        debtors.append({
            "contract": r["contract"], "number": r["contract__number"], "client": r["contract__client_name"],
            "lead": r["contract__lead"], "office_manager": manager, "currency": r["contract__currency"],
            "overdue_amount": str(r["debt"]), "overdue_items": r["items"], "oldest_due": r["oldest"],
            "days_overdue": (today - r["oldest"]).days,
        })
    return {"period": {"from": scope.date_from, "to": scope.date_to}, "summary": finance_block(scope),
            "received_by_month": by_month, "received_by_method": by_method, "aging": aging, "debtors": debtors}


# ---------- KPI ----------

def kpi(scope: Scope) -> list[dict]:
    """Xodimlar reytingi (dashboard/staff bilan bir xil raqamlar) + oylik rejaning hamma ko'rsatkichlari.
    Reja faqat davr bitta oy ichida va voronka tanlanmagan bo'lsa solishtiriladi."""
    rows = staff_rating(scope)
    same_month = (scope.date_from.year, scope.date_from.month) == (scope.date_to.year, scope.date_to.month)
    plans = {p.user_id: p for p in SalesPlan.objects.filter(month=scope.date_from.replace(day=1),
                                                            user__in=[r["user"] for r in rows])
             } if same_month and scope.pipeline is None else {}
    for r in rows:
        plan = plans.get(r["user"])
        r.update({
            "plan_sales": plan.sales if plan else None,
            "plan_pct": _pct(r["sales"], plan.sales) if plan else None,
            "plan_meetings": plan.meetings if plan else None,
            "plan_revenue": str(plan.revenue) if plan else None,
            "plan_currency": plan.currency if plan else None,
            "meetings_pct": _pct(r["meetings"], plan.meetings) if plan else None,
            "revenue_pct": _pct(Decimal(r["revenue"].get(plan.currency, "0")), plan.revenue) if plan else None,
        })
    return rows


# ---------- sotuv prognozi ----------

FORECAST_HISTORY_DAYS = 365


def forecast(scope: Scope) -> dict:
    """Voronkadagi ochiq bitimlar summasi × etapdan sotuvgacha yetish ehtimoli.
    Ehtimol — so'nggi 365 kunda yopilgan (yutilgan yoki yo'qotilgan) lidlardan: shu etapga yetganlarning
    qanchasi yutilgan etapda yopilgan. Tarix butun kompaniya bo'yicha olinadi (namuna kattaroq bo'lishi uchun),
    ochiq bitimlar esa tanlangan xodim / voronka bo'yicha.
    Voronka tanlanmasa va ular bir nechta bo'lsa — har voronka o'z ehtimollari bilan hisoblanadi (`pipelines`),
    jami shularning yig'indisi."""
    compared = compared_pipelines(scope)
    if not compared:
        return {**_pipeline_forecast(scope, scope.pipeline or default_pipeline()), "pipelines": []}
    rows = []
    total_amount: dict[str, Decimal] = defaultdict(Decimal)
    total_expected: dict[str, Decimal] = defaultdict(Decimal)
    sample = 0
    for p in compared:
        f = _pipeline_forecast(scope, p)
        sample += f["closed_sample"]
        for total, part in ((total_amount, f["total_amount"]), (total_expected, f["total_expected"])):
            for c, v in part.items():
                total[c] += Decimal(v)
        rows.append({"pipeline": p.id, "name": p.name, "is_active": p.is_active,
                     "leads": sum(s["leads"] for s in f["stages"]),
                     "leads_with_amount": sum(s["leads_with_amount"] for s in f["stages"]),
                     "amount": f["total_amount"], "expected": f["total_expected"]})
    return {"pipeline": None, "history_days": FORECAST_HISTORY_DAYS, "closed_sample": sample, "stages": [],
            "pipelines": rows, "total_amount": _money_str(total_amount),
            "total_expected": _money_str(total_expected)}


def _pipeline_forecast(scope: Scope, pipeline: Pipeline) -> dict:
    stages = list(pipeline.stages.filter(is_active=True).order_by("order", "id"))
    since = timezone.now() - timedelta(days=FORECAST_HISTORY_DAYS)
    closed = Lead.objects.filter(pipeline=pipeline, closed_at__gte=since,
                                 stage__kind__in=[StageKind.WON, StageKind.LOST])
    won_ids = set(closed.filter(stage__kind=StageKind.WON).values_list("id", flat=True))
    reached = dict(StageHistory.objects.filter(lead__in=closed).exclude(to_stage__kind=StageKind.LOST)
                   .values("lead").annotate(m=Max("to_stage__order")).values_list("lead", "m").order_by())

    open_leads = scope.leads().filter(pipeline=pipeline, closed_at__isnull=True)
    counts = dict(open_leads.values("stage").annotate(n=Count("id")).values_list("stage", "n").order_by())
    with_amount = dict(open_leads.filter(amount__isnull=False).values("stage").annotate(n=Count("id"))
                       .values_list("stage", "n").order_by())
    amounts: dict[int, dict[str, Decimal]] = defaultdict(dict)
    for r in (open_leads.filter(amount__isnull=False).values("stage", "currency")
              .annotate(total=Sum("amount")).order_by()):
        amounts[r["stage"]][r["currency"]] = r["total"]

    rows = []
    total_amount: dict[str, Decimal] = defaultdict(Decimal)
    total_expected: dict[str, Decimal] = defaultdict(Decimal)
    for st in stages:
        if st.kind != StageKind.OPEN:
            continue
        sample = [lead for lead, m in reached.items() if m is not None and m >= st.order]
        won = sum(1 for lead in sample if lead in won_ids)
        probability = _pct(won, len(sample))
        expected = {}
        for c, v in amounts[st.id].items():
            total_amount[c] += v
            if probability is not None:
                expected[c] = v * Decimal(str(probability)) / 100
                total_expected[c] += expected[c]
        rows.append({"stage": st.id, "name": st.name, "color": st.color, "leads": counts.get(st.id, 0),
                     "leads_with_amount": with_amount.get(st.id, 0), "amount": _money_str(amounts[st.id]),
                     "sample": len(sample), "won": won, "probability": probability,
                     "expected": _money_str(expected)})
    return {"pipeline": pipeline.id, "history_days": FORECAST_HISTORY_DAYS, "closed_sample": len(reached),
            "stages": rows, "total_amount": _money_str(total_amount), "total_expected": _money_str(total_expected)}
