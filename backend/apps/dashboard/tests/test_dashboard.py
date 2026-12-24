from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.accounts.models import Role
from apps.activity.models import Task
from apps.activity.services import create_note
from apps.automation.models import Notification, NotificationKind
from apps.configurator.models import CompanySettings, Pipeline, ReferenceItem, ReferenceKind, Stage, StageKind
from apps.crm.models import Lead, Quality
from apps.crm.services import intake_lead, move_lead
from apps.dashboard import services
from apps.dashboard.models import SalesPlan
from apps.dashboard.tasks import send_daily_report
from apps.meetings.models import Meeting, MeetingStatus
from apps.realty.models import Apartment, Building, Entrance, Project, Sale
from apps.telephony.models import Call, CallDirection, CallStatus

pytestmark = pytest.mark.django_db


@pytest.fixture
def funnel(db):
    p = Pipeline.objects.create(name="Sotuv")
    return {
        "new": Stage.objects.create(pipeline=p, name="Yangi", order=0),
        "contact": Stage.objects.create(pipeline=p, name="Aloqa", order=1),
        "meeting": Stage.objects.create(pipeline=p, name="Uchrashuv", order=2),
        "lost": Stage.objects.create(pipeline=p, name="Rad etdi", order=3, kind=StageKind.LOST),
    }


@pytest.fixture
def make_lead(funnel):
    counter = iter(range(1000, 9999))

    def _make(responsible=None, **kw):
        lead = intake_lead(phone=f"+99890{next(counter):07d}", **kw)[0]
        if responsible is not None:
            lead.responsible = responsible
            lead.save(update_fields=["responsible"])
        return lead
    return _make


@pytest.fixture
def apartment(db):
    project = Project.objects.create(name="JK")
    b = Building.objects.create(project=project, name="A", floors=2)
    e = Entrance.objects.create(building=b, number=1)
    return Apartment.objects.create(building=b, entrance=e, floor=1, number="1", rooms=2, area=Decimal("60"),
                                    price_per_m2=Decimal("1000"), total_price=Decimal("60000"), currency="USD")


def call(lead, user, direction=CallDirection.OUTBOUND, status=CallStatus.ANSWERED, talk=120, at=None, uid=[0]):
    uid[0] += 1
    return Call.objects.create(external_id=f"c{uid[0]}", direction=direction, status=status, lead=lead, user=user,
                               phone="+998900000000", started_at=at or timezone.now(), talk_seconds=talk)


def get(client, url="/api/dashboard/", **params):
    r = client.get(url, params)
    assert r.status_code == 200, r.data
    return r.data


def test_leads_calls_tasks_blocks(client_for, rop, operator, make_lead):
    site = ReferenceItem.objects.create(kind=ReferenceKind.SOURCE, name="Sayt formasi")
    a = make_lead(operator, source=site)
    b = make_lead(operator)
    make_lead(operator)
    Lead.objects.filter(pk=b.pk).update(quality=Quality.QUALIFIED)
    Task.objects.create(lead=a, responsible=operator, due_at=timezone.now() - timedelta(hours=1), text="kech")
    call(a, operator, talk=150)
    call(a, operator, direction=CallDirection.INBOUND, status=CallStatus.MISSED, talk=0)

    data = get(client_for(rop))
    leads, calls, tasks = data["leads"], data["calls"], data["tasks"]
    assert leads["created"] == 3 and leads["qualified"] == 1
    assert {"source": "Sayt formasi", "source_id": site.id, "count": 1} in leads["by_source"]
    assert calls == {"inbound": 1, "outbound": 1, "missed": 1, "answered": 1, "talk_minutes": 2,
                     "first_response_seconds": calls["first_response_seconds"]}
    assert calls["first_response_seconds"] is not None and calls["first_response_seconds"] < 60
    assert tasks["overdue"] == 1 and tasks["leads_without_task"] == 2


def test_operator_sees_only_own_numbers_and_cannot_pick_other_user(client_for, make_user, make_lead):
    me, other = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    make_lead(me)
    make_lead(other)
    make_lead(other)
    data = get(client_for(me), user=other.id)
    assert data["user"] == me.id and data["leads"]["created"] == 1
    rows = get(client_for(me), "/api/dashboard/staff/")
    assert [r["user"] for r in rows] == [me.id]


def test_rop_filters_by_user(client_for, rop, make_user, make_lead):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    make_lead(a)
    make_lead(b)
    make_lead(b)
    assert get(client_for(rop))["leads"]["created"] == 3
    assert get(client_for(rop), user=b.id)["leads"]["created"] == 2


def test_period_filter(client_for, rop, make_lead):
    old = make_lead()
    Lead.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=40))
    make_lead()
    assert get(client_for(rop), period="today")["leads"]["created"] == 1
    week_ago = timezone.localdate() - timedelta(days=45)
    data = get(client_for(rop), period="custom", date_from=week_ago, date_to=timezone.localdate())
    assert data["leads"]["created"] == 2
    r = client_for(rop).get("/api/dashboard/", {"period": "custom"})
    assert r.status_code == 400
    r = client_for(rop).get("/api/dashboard/", {"period": "custom", "date_from": "2026-01-10", "date_to": "2026-01-01"})
    assert r.status_code == 400


def test_funnel_conversion_counts_skipped_stages(client_for, rop, make_lead, funnel):
    leads = [make_lead() for _ in range(4)]
    move_lead(leads[0], funnel["contact"], rop)
    move_lead(leads[0], funnel["meeting"], rop)
    move_lead(leads[1], funnel["meeting"], rop)  # 'Aloqa' tashlab o'tildi — baribir o'tgan sanaladi
    move_lead(leads[2], funnel["contact"], rop)
    Lead.objects.filter(pk__in=[x.pk for x in leads]).update(amount=Decimal("50000"))

    stages = {s["name"]: s for s in get(client_for(rop))["funnel"]["stages"]}
    assert stages["Yangi"]["reached"] == 4 and stages["Yangi"]["conversion"] is None
    assert stages["Aloqa"]["reached"] == 3 and stages["Aloqa"]["conversion"] == 75.0
    assert stages["Uchrashuv"]["reached"] == 2 and stages["Uchrashuv"]["conversion"] == pytest.approx(66.7)
    assert stages["Uchrashuv"]["count"] == 2 and stages["Uchrashuv"]["amount"] == {"USD": "100000.00"}
    assert stages["Yangi"]["avg_days"] == 0.0  # Yangi'dan chiqqanlar shu kuni chiqdi


def test_losses_block(client_for, rop, make_lead, funnel):
    reason = ReferenceItem.objects.create(kind=ReferenceKind.REFUSE_REASON, name="Qimmat")
    lead = make_lead()
    move_lead(lead, funnel["contact"], rop)
    move_lead(lead, funnel["lost"], rop, updates={"loss_reason": reason})
    losses = get(client_for(rop))["losses"]
    assert losses["total"] == 1
    assert losses["by_reason"] == [{"reason_id": reason.id, "reason": "Qimmat", "count": 1}]
    assert losses["by_stage"] == [{"stage": "Aloqa", "count": 1}]
    lost_row = next(s for s in get(client_for(rop))["funnel"]["stages"] if s["kind"] == StageKind.LOST)
    assert lost_row["count"] == 1 and lost_row["reached"] is None


def test_sales_plan_fact(client_for, rop, operator, make_lead, apartment, office):
    lead = make_lead(operator)
    now = timezone.now()
    Meeting.objects.create(lead=lead, office_manager=office, starts_at=now, ends_at=now + timedelta(hours=1),
                           status=MeetingStatus.ARRIVED, booked_by=operator)
    Sale.objects.create(apartment=apartment, lead=lead, list_price=Decimal("60000"), price=Decimal("57000"),
                        currency="USD")
    SalesPlan.objects.create(month=timezone.localdate().replace(day=1), meetings=4, sales=2,
                             revenue=Decimal("114000"), currency="USD")

    sales = get(client_for(rop), period="today")["sales"]
    assert sales["meetings_held"] == 1 and sales["sales"] == 1 and sales["sold_area"] == "60.00"
    assert sales["revenue"] == {"USD": "57000.00"}
    assert sales["plan"]["sales_pct"] == 50.0 and sales["plan"]["revenue_pct"] == 50.0
    assert sales["plan"]["meetings_pct"] == 25.0

    other_project = Project.objects.create(name="Boshqa")
    assert get(client_for(rop), project=other_project.id)["sales"]["sales"] == 0


def test_staff_rating(client_for, rop, make_user, make_lead, apartment):
    best, idle = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    lead = make_lead(best)
    make_lead(best)
    call(lead, best, talk=600)
    Sale.objects.create(apartment=apartment, lead=lead, list_price=Decimal("60000"), price=Decimal("60000"),
                        currency="USD")
    SalesPlan.objects.create(month=timezone.localdate().replace(day=1), user=best, sales=4)
    rows = get(client_for(rop), "/api/dashboard/staff/")
    top = rows[0]
    assert top["user"] == best.id and top["sales"] == 1 and top["leads"] == 2 and top["conversion"] == 50.0
    assert top["talk_minutes"] == 10 and top["plan_pct"] == 25.0
    assert rows[1]["user"] == idle.id and rows[1]["sales"] == 0 and rows[1]["plan_pct"] is None


def test_plans_crud_rop_only(client_for, rop, operator):
    month = timezone.localdate().replace(day=15).isoformat()
    r = client_for(rop).post("/api/dashboard/plans/", {"month": month, "user": operator.id, "sales": 3},
                             format="json")
    assert r.status_code == 201 and r.data["month"].endswith("-01")
    dup = client_for(rop).post("/api/dashboard/plans/", {"month": month, "user": operator.id, "sales": 5},
                               format="json")
    assert dup.status_code == 400
    company = client_for(rop).post("/api/dashboard/plans/", {"month": month, "sales": 30}, format="json")
    assert company.status_code == 201 and company.data["user_name"] == "Kompaniya"
    assert client_for(rop).post("/api/dashboard/plans/", {"month": month, "user": rop.id},
                                format="json").status_code == 400
    assert client_for(operator).post("/api/dashboard/plans/", {"month": month, "sales": 1},
                                     format="json").status_code == 403
    assert client_for(operator).get("/api/dashboard/plans/").data["count"] == 2  # o'ziniki + kompaniya


def test_daily_report_sent_once_after_report_time(rop, operator, make_lead):
    make_lead(operator)
    s = CompanySettings.get()
    s.daily_report_time = timezone.localtime().time().replace(hour=0, minute=0)
    s.save()
    assert send_daily_report() == 1
    assert send_daily_report() == 0  # bugun allaqachon yuborilgan
    n = Notification.objects.get(user=rop, kind=NotificationKind.DAILY_REPORT)
    assert "Bugun tushgan lidlar: 1" in n.text and str(operator) in n.text


def test_daily_report_per_staff(rop, operator, make_user, make_lead, funnel):
    idle = make_user(role=Role.OPERATOR)
    leads = [make_lead(operator) for _ in range(3)]
    move_lead(leads[0], funnel["contact"], operator)
    move_lead(leads[1], funnel["contact"], operator)
    move_lead(leads[2], funnel["meeting"], operator)
    create_note(leads[0], operator, text="Qayta qo'ng'iroq qilaman")
    call(leads[0], operator)
    text = services.daily_report_text()
    mine = text.split(f"👤 {operator}\n")[1].split("\n\n")[0]
    assert "Mijozlar bilan ishladi: 3" in mine
    assert "Qo'ng'iroqlar: 1, gaplashdi 1 (2 daq)" in mine
    assert "Yangi lidlar: 3" in mine
    assert "Etapga o'tkazdi: 3 (Aloqa 2, Uchrashuv 1)" in mine
    assert "Izohlar: 1" in mine
    assert f"👤 {idle}\n• Bugun faoliyat yo'q" in text
    assert f"👤 {rop}\n" not in text  # faqat operator va ofis menejerlari (ism boshqa ism ichida uchrashi mumkin)


def test_daily_report_waits_for_report_time(rop):
    s = CompanySettings.get()
    s.daily_report_time = timezone.localtime().time().replace(hour=23, minute=59, second=59)
    s.save()
    early = timezone.localtime().replace(hour=10)
    assert send_daily_report(now=early) == 0
    assert services.daily_report_text().startswith("Kunlik hisobot")


def test_daily_report_income_from_sales_and_payments(rop, operator, make_user, make_lead):
    """Tushum — sotuv yozuvidan (Ish stoli bilan bir xil); to'lovlar — tasdiqlanganlari, usuli bilan."""
    from apps.contracts import services as contracts
    from apps.contracts.models import Payment, PaymentStatus
    from apps.realty.services import create_free_sale

    other = make_user(role=Role.OPERATOR, first_name="Boshqa operator")  # tasodifiy ism takrorlanmasin
    a, b, c = make_lead(operator), make_lead(operator), make_lead(other)
    create_free_sale(a, rop, title="Pishiriq kursi", price=Decimal("500000"))
    sale_b = create_free_sale(b, rop, title="Pishiriq kursi", price=Decimal("800000"))
    create_free_sale(c, rop, title="Pishiriq kursi", price=Decimal("200000"))
    contract = contracts.create_contract(sale_b, rop, down_payment=Decimal("300000"), months=1, client_name="Ali")
    today = timezone.localdate()
    Payment.objects.create(contract=contract, amount=Decimal("300000"), currency="UZS", paid_at=today,
                           method="click", status=PaymentStatus.APPROVED)
    Payment.objects.create(contract=contract, amount=Decimal("100000"), currency="UZS", paid_at=today,
                           method="cash", status=PaymentStatus.PENDING)  # tasdiqlanmagan — kirmaydi

    text = services.daily_report_text()
    assert "Jami tushum: 1 500 000 so'm" in text
    assert "Tasdiqlangan to'lovlar: 300 000 so'm (Click 300 000 so'm)" in text
    mine = text.split(f"👤 {operator}\n")[1].split("\n\n")[0]
    assert "Tushum: 1 300 000 so'm" in mine and "To'lovlar: 300 000 so'm (Click 300 000 so'm)" in mine
    theirs = text.split(f"👤 {other}\n")[1].split("\n\n")[0]
    assert "Tushum: 200 000 so'm" in theirs and "To'lovlar" not in theirs


def test_pipeline_choice_scopes_every_block(client_for, rop, operator, make_user, make_lead):
    """Voronka tanlansa lidlar, qo'ng'iroqlar, voronka bloki va reyting faqat shu voronkadan; umumiy reja — yo'q."""
    make_lead(operator)
    call(make_lead(operator), operator)
    other = Pipeline.objects.create(name="Ingliz tili", order=5)
    stage = Stage.objects.create(pipeline=other, name="Yangi", order=0)
    lead = make_lead(operator)
    Lead.objects.filter(pk=lead.pk).update(pipeline=other, stage=stage)
    call(lead, operator)
    month = timezone.localdate().replace(day=1)
    SalesPlan.objects.create(month=month, sales=10, meetings=10, revenue=100)
    SalesPlan.objects.create(month=month, user=operator, sales=5, meetings=5, revenue=50)
    rop_client = client_for(rop)

    d = get(rop_client)
    assert d["leads"]["created"] == 3 and d["calls"]["outbound"] == 2 and d["sales"]["plan"] is not None
    # Tanlanmagan: etaplar qo'shilmaydi, har voronka alohida qator
    assert d["funnel"]["pipeline"] is None and d["funnel"]["stages"] == [] and d["funnel"]["cohort"] == 3
    assert [(p["name"], p["open"], p["cohort"], p["won"]) for p in d["funnel"]["pipelines"]] == [
        ("Sotuv", 2, 2, 0), ("Ingliz tili", 1, 1, 0)]
    own = get(client_for(make_user(role=Role.OPERATOR)))["funnel"]["pipelines"]
    assert [p["open"] for p in own] == [0, 0]  # boshqa operatorning lidlari ko'rinmaydi

    for client, params in ((rop_client, {}), (rop_client, {"user": operator.id}), (client_for(operator), {})):
        d = get(client, pipeline=other.id, **params)
        assert d["leads"]["created"] == 1 and d["calls"]["outbound"] == 1
        assert d["funnel"]["pipeline"] == other.id and [s["stage"] for s in d["funnel"]["stages"]] == [stage.id]
        assert d["sales"]["plan"] is None

    all_row, = get(rop_client, "/api/dashboard/staff/", user=operator.id)
    row, = get(rop_client, "/api/dashboard/staff/", user=operator.id, pipeline=other.id)
    assert (all_row["leads"], all_row["calls_outbound"], all_row["plan_sales"]) == (3, 2, 5)
    assert (row["leads"], row["calls_outbound"], row["plan_sales"]) == (1, 1, None)
