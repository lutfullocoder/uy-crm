from datetime import date, timedelta
from decimal import Decimal
from io import BytesIO

import pytest
from django.db.models import F
from django.utils import timezone
from openpyxl import load_workbook

from apps.accounts.models import Role
from apps.configurator.models import (CustomField, FieldType, Pipeline, ReferenceItem, ReferenceKind, Stage,
                                      StageKind)
from apps.contracts import services as contracts
from apps.crm.models import Lead, Quality
from apps.crm.services import intake_lead, move_lead
from apps.dashboard.models import SalesPlan
from apps.meetings.models import Meeting, MeetingStatus
from apps.realty.models import Apartment, Building, Entrance, Project, Sale
from apps.reports.models import AdSpend, ExportLog
from apps.reports.services import spend_in_period

pytestmark = pytest.mark.django_db

REPORTS = ["marketing", "portrait", "losses", "finance", "kpi", "forecast"]


@pytest.fixture
def funnel(db):
    p = Pipeline.objects.create(name="Sotuv")
    return {
        "new": Stage.objects.create(pipeline=p, name="Yangi", order=0),
        "contact": Stage.objects.create(pipeline=p, name="Aloqa", order=1),
        "meeting": Stage.objects.create(pipeline=p, name="Uchrashuv", order=2),
        "won": Stage.objects.create(pipeline=p, name="Sotib oldi", order=3, kind=StageKind.WON),
        "lost": Stage.objects.create(pipeline=p, name="Rad etdi", order=4, kind=StageKind.LOST),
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
def make_apartment(db):
    project = Project.objects.create(name="JK")
    b = Building.objects.create(project=project, name="A", floors=5)
    e = Entrance.objects.create(building=b, number=1)
    counter = iter(range(1, 999))

    def _make(rooms=2, area="60"):
        return Apartment.objects.create(building=b, entrance=e, floor=1, number=str(next(counter)), rooms=rooms,
                                        area=Decimal(area), price_per_m2=Decimal("1000"),
                                        total_price=Decimal("60000"), currency="USD")
    return _make


@pytest.fixture
def sources(db):
    return {name: ReferenceItem.objects.create(kind=ReferenceKind.SOURCE, name=name)
            for name in ("Instagram", "Sayt")}


def get(client, report, **params):
    r = client.get(f"/api/reports/{report}/", params)
    assert r.status_code == 200, r.data
    return r.data


def dashboard(client, **params):
    r = client.get("/api/dashboard/", params)
    assert r.status_code == 200, r.data
    return r.data


def sell(lead, apartment, price="60000"):
    return Sale.objects.create(apartment=apartment, lead=lead, list_price=Decimal(price), price=Decimal(price),
                               currency="USD")


# ---------- ruxsat ----------

@pytest.mark.parametrize("role", [Role.OPERATOR, Role.OFFICE_MANAGER])
def test_reports_are_rop_only(client_for, make_user, funnel, role):
    c = client_for(make_user(role=role))
    for report in REPORTS + ["ad-spend", "exports"]:
        assert c.get(f"/api/reports/{report}/").status_code == 403, report
    assert c.get("/api/reports/export/", {"report": "kpi"}).status_code == 403
    assert client_for().get("/api/reports/kpi/").status_code == 401


def test_every_report_opens_on_empty_database(client_for, rop, funnel):
    for report in REPORTS:
        get(client_for(rop), report)


# ---------- marketing ----------

def test_marketing_matches_dashboard_and_counts_cost(client_for, rop, office, make_lead, sources, make_apartment):
    insta, site = sources["Instagram"], sources["Sayt"]
    a, b, c = (make_lead(source=insta) for _ in range(3))
    make_lead(source=site)
    make_lead()
    Lead.objects.filter(pk__in=[a.pk, b.pk]).update(quality=Quality.QUALIFIED)
    now = timezone.now()
    Meeting.objects.create(lead=a, office_manager=office, starts_at=now, ends_at=now + timedelta(hours=1),
                           status=MeetingStatus.ARRIVED)
    sell(a, make_apartment(), "57000")
    month = timezone.localdate().replace(day=1)
    AdSpend.objects.create(month=month, source=insta, amount=Decimal("3000000"), currency="UZS")
    # Faqat kunlar ulushi tushadigan davr bo'lmasin — butun oyni so'raymiz
    last = month.replace(day=28) + timedelta(days=4)
    d2 = last - timedelta(days=last.day)
    data = get(client_for(rop), "marketing", period="custom", date_from=month, date_to=d2)

    rows = {r["source"]: r for r in data["rows"]}
    assert rows["Instagram"]["leads"] == 3 and rows["Instagram"]["qualified"] == 2
    assert rows["Instagram"]["meetings"] == 1 and rows["Instagram"]["sales"] == 1
    assert rows["Instagram"]["revenue"] == {"USD": "57000.00"}
    assert rows["Instagram"]["spend"] == {"UZS": "3000000.00"}
    assert rows["Instagram"]["cost_per_lead"] == {"UZS": "1000000.00"}
    assert rows["Instagram"]["cost_per_qualified"] == {"UZS": "1500000.00"}
    assert rows["Instagram"]["cost_per_sale"] == {"UZS": "3000000.00"}
    assert rows["Instagram"]["conversion"] == pytest.approx(33.3)
    assert rows["Ko'rsatilmagan"]["leads"] == 1 and rows["Ko'rsatilmagan"]["source_id"] is None
    assert data["total"]["leads"] == 5

    dash = dashboard(client_for(rop), period="custom", date_from=month, date_to=d2)["leads"]
    assert data["total"]["leads"] == dash["created"]
    assert data["total"]["qualified"] == dash["qualified"]
    assert {(r["source_id"], r["leads"]) for r in data["rows"]} == \
        {(r["source_id"], r["count"]) for r in dash["by_source"]}


def test_marketing_spend_without_leads_and_by_campaign(client_for, rop, make_lead, sources):
    insta, site = sources["Instagram"], sources["Sayt"]
    make_lead(source=insta, campaign="Bahor")
    make_lead(source=insta, campaign="Bahor")
    make_lead(source=insta, campaign="Yoz")
    month = timezone.localdate().replace(day=1)
    AdSpend.objects.create(month=month, source=insta, campaign="Bahor", amount=Decimal("100"), currency="USD")
    AdSpend.objects.create(month=month, source=site, amount=Decimal("50"), currency="USD")

    data = get(client_for(rop), "marketing", group_by="campaign", period="custom",
               date_from=month, date_to=month.replace(day=28) if month.month == 2 else month.replace(day=30))
    rows = {(r["source"], r["campaign"]): r for r in data["rows"]}
    assert rows[("Instagram", "Bahor")]["leads"] == 2
    assert rows[("Instagram", "Yoz")]["spend"] == {}
    assert rows[("Sayt", "")]["leads"] == 0 and rows[("Sayt", "")]["cost_per_lead"] == {}
    assert data["total"]["leads"] == 3 and data["spend_included"] is True


def test_marketing_hides_spend_for_single_user(client_for, rop, operator, make_lead, sources):
    make_lead(operator, source=sources["Instagram"])
    AdSpend.objects.create(month=timezone.localdate().replace(day=1), source=sources["Instagram"],
                           amount=Decimal("100"), currency="USD")
    data = get(client_for(rop), "marketing", user=operator.id)
    assert data["spend_included"] is False and data["total"]["spend"] == {} and data["total"]["leads"] == 1


def test_spend_is_prorated_by_days(sources):
    AdSpend.objects.create(month=date(2026, 6, 1), source=sources["Sayt"], amount=Decimal("3000"), currency="USD")
    AdSpend.objects.create(month=date(2026, 7, 1), source=sources["Sayt"], amount=Decimal("310"), currency="USD")
    key = (sources["Sayt"].id,)
    assert spend_in_period(date(2026, 6, 1), date(2026, 6, 30), by_campaign=False)[key] == {"USD": Decimal("3000")}
    half = spend_in_period(date(2026, 6, 16), date(2026, 7, 10), by_campaign=False)[key]["USD"]
    assert half == Decimal("1500") + Decimal("100")  # iyunning 15/30 qismi + iyulning 10/31 qismi


# ---------- mijoz portreti ----------

def test_portrait_leads_and_buyers(client_for, rop, make_lead, make_apartment, sources):
    CustomField.objects.create(name="Xona", code="rooms", field_type=FieldType.SELECT, options=["1", "2", "3"])
    CustomField.objects.create(name="Budjet", code="budget", field_type=FieldType.NUMBER)
    CustomField.objects.create(name="Maqsad", code="goal", field_type=FieldType.MULTISELECT,
                               options=["Yashash", "Investitsiya"])
    CustomField.objects.create(name="Ipoteka", code="mortgage", field_type=FieldType.CHECKBOX)
    CustomField.objects.create(name="Izoh", code="comment", field_type=FieldType.TEXT)
    a = make_lead(source=sources["Sayt"], custom_data={"rooms": "2", "budget": 50000, "goal": ["Yashash"],
                                                       "mortgage": True})
    make_lead(custom_data={"rooms": "2", "budget": 70000, "goal": ["Yashash", "Investitsiya"], "mortgage": False})
    make_lead(custom_data={"rooms": "3"})

    data = get(client_for(rop), "portrait")
    assert data["count"] == 3 and data["apartments"] is None
    fields = {f["code"]: f for f in data["fields"]}
    assert "comment" not in fields
    assert fields["rooms"]["values"] == [{"label": "2", "count": 2}, {"label": "3", "count": 1}]
    assert fields["budget"]["stats"] == {"min": "50000", "max": "70000", "avg": "60000.00", "median": "60000.00"}
    assert fields["budget"]["empty"] == 1
    assert {"label": "Yashash", "count": 2} in fields["goal"]["values"] and fields["goal"]["filled"] == 2
    assert fields["mortgage"]["values"] == [{"label": "Ha", "count": 1}, {"label": "Yo'q", "count": 1}]
    assert {"label": "Sayt", "count": 1} in data["by_source"]

    sell(a, make_apartment(rooms=3, area="80"), "72000")
    buyers = get(client_for(rop), "portrait", basis="buyers")
    assert buyers["count"] == 1
    assert buyers["apartments"] == {"sales": 1, "by_rooms": [{"label": "3 xona", "count": 1}],
                                    "avg_area": "80.00", "avg_price": {"USD": "72000.00"}}


# ---------- yo'qotishlar ----------

def test_losses_match_dashboard(client_for, rop, operator, make_lead, funnel):
    reason = ReferenceItem.objects.create(kind=ReferenceKind.REFUSE_REASON, name="Qimmat")
    for _ in range(2):
        lead = make_lead(operator)
        move_lead(lead, funnel["contact"], rop)
        move_lead(lead, funnel["lost"], rop, updates={"loss_reason": reason})
    move_lead(make_lead(), funnel["lost"], rop, updates={"loss_reason": reason})

    data = get(client_for(rop), "losses")
    dash = dashboard(client_for(rop), period="month")["losses"]
    assert data["total"] == dash["total"] == 3
    assert data["by_reason"] == dash["by_reason"] and data["by_stage"] == dash["by_stage"]
    assert {"stage": "Aloqa", "reason": "Qimmat", "count": 2} in data["matrix"]
    users = {r["user"]: r["count"] for r in data["by_user"]}
    assert users == {operator.id: 2, None: 1}

    # Hisobot raqami bosilganda lidlar ro'yxati xuddi shu sonni beradi (yopilgan sana + etap turi filtri).
    today = timezone.localdate().isoformat()
    lost_q = {"closed_from": today, "closed_to": today, "stage_kind": "lost"}
    leads = client_for(rop).get("/api/leads/", lost_q).json()
    assert leads["count"] == 3
    by_reason = client_for(rop).get("/api/leads/", {**lost_q, "loss_reason": data["by_reason"][0]["reason_id"]}).json()
    assert data["by_reason"][0]["reason_id"] == reason.id and by_reason["count"] == 3
    mine = client_for(rop).get("/api/leads/", {**lost_q, "responsible": operator.id}).json()
    assert mine["count"] == 2
    assert all("source_id" in r for r in data["by_source"])


# ---------- moliya ----------

def test_finance_matches_dashboard_and_ages_debt(client_for, rop, office, make_lead, make_apartment):
    lead = make_lead(name="Aziz Karimov")
    lead.office_manager = office
    lead.save(update_fields=["office_manager"])
    from apps.realty.services import create_sale

    sale = create_sale(make_apartment(), lead, rop, price=Decimal("60000"))
    start = timezone.localdate() - timedelta(days=100)
    contract = contracts.create_contract(sale, office, down_payment=Decimal("10000"), months=10, contract_date=start)
    contracts.sign_contract(contract, rop)
    contracts.add_payment(contract, rop, amount=Decimal("12000"), paid_at=timezone.localdate(), method="cash")

    data = get(client_for(rop), "finance")
    dash = dashboard(client_for(rop), period="month")["finance"]
    assert data["summary"] == dash
    assert data["summary"]["received"] == {"USD": "12000.00"}
    month = timezone.localdate().replace(day=1)
    assert data["received_by_month"] == [{"month": month.isoformat(), "currency": "USD", "amount": "12000.00"}]
    assert data["received_by_method"] == [{"method": "cash", "currency": "USD", "amount": "12000.00"}]

    aged = sum(Decimal(v.get("USD", "0")) for v in data["aging"].values())
    assert aged == Decimal(dash["overdue"]["USD"]) > 0
    assert data["aging"]["60+"]  # to'lov eng eski qatorlarni yopgan, lekin 100 kunlik qarz hali bor
    [debtor] = data["debtors"]
    assert debtor["number"] == contract.number and debtor["overdue_amount"] == dash["overdue"]["USD"]
    oldest = contract.schedule.filter(paid_amount__lt=F("amount")).order_by("due_date").first()
    assert debtor["oldest_due"] == oldest.due_date.isoformat()
    assert debtor["days_overdue"] == (timezone.localdate() - oldest.due_date).days


# ---------- KPI ----------

def test_kpi_matches_staff_rating_with_plan(client_for, rop, make_user, make_lead, make_apartment, office):
    seller = make_user(role=Role.OPERATOR)
    lead = make_lead(seller)
    make_lead(seller)
    now = timezone.now()
    Meeting.objects.create(lead=lead, office_manager=office, starts_at=now, ends_at=now + timedelta(hours=1),
                           booked_by=seller)
    sell(lead, make_apartment(), "50000")
    SalesPlan.objects.create(month=timezone.localdate().replace(day=1), user=seller, meetings=4, sales=2,
                             revenue=Decimal("200000"), currency="USD")

    rows = {r["user"]: r for r in get(client_for(rop), "kpi")}
    staff = {r["user"]: r for r in client_for(rop).get("/api/dashboard/staff/", {"period": "month"}).data}
    row = rows[seller.id]
    for key in staff[seller.id]:
        assert row[key] == staff[seller.id][key], key
    assert row["plan_sales"] == 2 and row["plan_pct"] == 50.0
    assert row["meetings_pct"] == 25.0 and row["revenue_pct"] == 25.0 and row["plan_currency"] == "USD"
    assert rows[office.id]["plan_meetings"] is None


# ---------- prognoz ----------

def test_forecast_uses_history_probability(client_for, rop, make_lead, funnel):
    # Tarix: uchrashuvga yetgan 4 liddan 1 tasi sotib oldi; aloqaga yetgan 5 tadan ham 1 tasi.
    for i in range(4):
        lead = make_lead()
        move_lead(lead, funnel["meeting"], rop)
        move_lead(lead, funnel["won"] if i == 0 else funnel["lost"], rop)
    lead = make_lead()
    move_lead(lead, funnel["contact"], rop)
    move_lead(lead, funnel["lost"], rop)
    # Ochiq bitimlar
    open_meeting = make_lead()
    move_lead(open_meeting, funnel["meeting"], rop, updates={"amount": Decimal("80000"), "currency": "USD"})
    make_lead()

    data = get(client_for(rop), "forecast")
    stages = {s["name"]: s for s in data["stages"]}
    assert set(stages) == {"Yangi", "Aloqa", "Uchrashuv"}
    assert stages["Uchrashuv"]["sample"] == 4 and stages["Uchrashuv"]["won"] == 1
    assert stages["Uchrashuv"]["probability"] == 25.0
    assert stages["Uchrashuv"]["expected"] == {"USD": "20000.00"}
    assert stages["Aloqa"]["probability"] == 20.0 and stages["Yangi"]["leads"] == 1
    assert stages["Yangi"]["leads_with_amount"] == 0 and stages["Yangi"]["expected"] == {}
    assert data["total_amount"] == {"USD": "80000.00"} and data["total_expected"] == {"USD": "20000.00"}
    assert data["closed_sample"] == 5


# ---------- eksport ----------

def test_export_xlsx_and_audit_log(client_for, rop, make_lead, sources):
    make_lead(source=sources["Sayt"])
    c = client_for(rop)
    for report in REPORTS:
        r = c.get("/api/reports/export/", {"report": report, "period": "month"})
        assert r.status_code == 200, report
        assert r["Content-Type"].startswith("application/vnd.openxmlformats")
        assert f'filename="{report}_' in r["Content-Disposition"]
        wb = load_workbook(BytesIO(r.content))
        assert wb.sheetnames[0] == "Ma'lumot" and len(wb.sheetnames) > 1

    wb = load_workbook(BytesIO(c.get("/api/reports/export/", {"report": "marketing"}).content))
    ws = wb["Marketing"]
    assert ws["A1"].value == "Manba" and ws["B1"].value == "Lidlar"
    assert [ws.cell(i, 1).value for i in range(2, ws.max_row + 1)] == ["Sayt", "Jami"]
    assert ws["B2"].value == 1

    assert ExportLog.objects.count() == len(REPORTS) + 1
    log = ExportLog.objects.first()
    assert log.user == rop and log.report == "marketing" and log.params["period"] == "month"
    listed = c.get("/api/reports/exports/").data
    assert listed["count"] == len(REPORTS) + 1 and listed["results"][0]["user_name"] == str(rop)
    assert c.get("/api/reports/export/", {"report": "nima"}).status_code == 400


# ---------- reklama xarajati ----------

def test_ad_spend_crud(client_for, rop, sources):
    c = client_for(rop)
    insta = sources["Instagram"]
    r = c.post("/api/reports/ad-spend/", {"month": "2026-06-17", "source": insta.id, "amount": "5000000",
                                          "currency": "UZS"}, format="json")
    assert r.status_code == 201 and r.data["month"] == "2026-06-01" and r.data["source_name"] == "Instagram"
    dup = c.post("/api/reports/ad-spend/", {"month": "2026-06-01", "source": insta.id, "amount": "1",
                                            "currency": "UZS"}, format="json")
    assert dup.status_code == 400
    other_campaign = c.post("/api/reports/ad-spend/", {"month": "2026-06-01", "source": insta.id, "amount": "1",
                                                       "currency": "UZS", "campaign": " Bahor "}, format="json")
    assert other_campaign.status_code == 201 and other_campaign.data["campaign"] == "Bahor"
    reason = ReferenceItem.objects.create(kind=ReferenceKind.REFUSE_REASON, name="Qimmat")
    assert c.post("/api/reports/ad-spend/", {"month": "2026-06-01", "source": reason.id, "amount": "1"},
                  format="json").status_code == 400
    assert c.post("/api/reports/ad-spend/", {"month": "2026-07-01", "source": insta.id, "amount": "-1"},
                  format="json").status_code == 400
    assert c.patch(f"/api/reports/ad-spend/{r.data['id']}/", {"amount": "6000000"},
                   format="json").data["amount"] == "6000000.00"
    assert c.get("/api/reports/ad-spend/", {"month": "2026-06-01"}).data["count"] == 2


def test_export_pdf_with_cyrillic_names(client_for, rop, office, make_lead, make_apartment):
    from apps.realty.services import create_sale

    lead = make_lead(name="Азиз Каримов")
    lead.office_manager = office
    lead.save(update_fields=["office_manager"])
    sale = create_sale(make_apartment(), lead, rop, price=Decimal("60000"))
    contract = contracts.create_contract(sale, office, down_payment=Decimal("10000"), months=10,
                                         contract_date=timezone.localdate() - timedelta(days=70))
    contracts.sign_contract(contract, rop)

    c = client_for(rop)
    for report in REPORTS:
        r = c.get("/api/reports/export/", {"report": report, "file_format": "pdf"})
        assert r.status_code == 200, report
        assert r["Content-Type"] == "application/pdf" and r.content.startswith(b"%PDF")
        assert f'filename="{report}_' in r["Content-Disposition"] and ".pdf" in r["Content-Disposition"]
        assert b"DejaVu" in r.content  # kirill harflari uchun shrift ichiga joylangan
    assert ExportLog.objects.filter(file_format="pdf").count() == len(REPORTS)
    assert c.get("/api/reports/export/", {"report": "kpi", "file_format": "docx"}).status_code == 400


def test_leads_export_xlsx_with_filters_and_audit(client_for, rop, operator, make_lead, sources):
    CustomField.objects.create(name="Budjet", code="budget", field_type=FieldType.NUMBER)
    a = make_lead(name="Ali Valiyev", source=sources["Sayt"], custom_data={"budget": 80000})
    make_lead(name="Bobur Karimov", source=sources["Instagram"])

    c = client_for(rop)
    r = c.get("/api/reports/leads-export/", {"source": sources["Sayt"].id})
    assert r.status_code == 200
    assert r["Content-Type"].startswith("application/vnd.openxmlformats")
    assert 'filename="lidlar_' in r["Content-Disposition"]
    ws = load_workbook(BytesIO(r.content))["Lidlar"]
    headers = [cell.value for cell in ws[1]]
    assert headers[:4] == ["ID", "Mijoz", "Telefon", "Etap"] and headers[-1] == "Budjet"
    # Filtr bo'yicha faqat bitta lid.
    assert ws.max_row == 2
    assert ws["A2"].value == a.id and ws["B2"].value == "Ali Valiyev" and ws.cell(2, len(headers)).value == 80000

    assert c.get("/api/reports/leads-export/", {"q": "Bobur"}).status_code == 200
    log = ExportLog.objects.first()
    assert log.report == "leads" and log.user == rop and log.params == {"q": "Bobur"}

    # Faylda telefon raqamlari bor — operator yuklab ololmaydi.
    assert client_for(operator).get("/api/reports/leads-export/").status_code == 403
    assert ExportLog.objects.count() == 2


def test_reports_by_pipeline(client_for, rop, operator, make_lead, sources):
    """Voronka tanlansa: lidlar shu voronkadan, reklama xarajati va reja ko'rsatilmaydi, prognoz — uning etaplari."""
    make_lead(operator, source=sources["Instagram"])
    other = Pipeline.objects.create(name="Ingliz tili", order=5)
    stage = Stage.objects.create(pipeline=other, name="Yangi", order=0)
    lead = make_lead(operator, source=sources["Instagram"])
    Lead.objects.filter(pk=lead.pk).update(pipeline=other, stage=stage, amount=Decimal("500"))
    month = timezone.localdate().replace(day=1)
    AdSpend.objects.create(month=month, source=sources["Instagram"], amount=Decimal("100"), currency="USD")
    SalesPlan.objects.create(month=month, user=operator, sales=5, meetings=5, revenue=50)
    client = client_for(rop)

    d = get(client, "marketing")
    assert d["total"]["leads"] == 2 and d["spend_included"] and d["total"]["spend"]
    d = get(client, "marketing", pipeline=other.id)
    assert d["total"]["leads"] == 1 and not d["spend_included"] and d["total"]["spend"] == {}

    row, = get(client, "kpi", pipeline=other.id)
    assert row["leads"] == 1 and row["plan_sales"] is None and row["plan_meetings"] is None
    d = get(client, "forecast", pipeline=other.id)
    assert d["pipeline"] == other.id and [(s["stage"], s["leads"]) for s in d["stages"]] == [(stage.id, 1)]
    assert d["pipelines"] == [] and d["total_amount"] == {"USD": "500.00"}
    d = get(client, "forecast")
    assert d["pipeline"] is None and d["stages"] == [] and d["total_amount"] == {"USD": "500.00"}
    assert [(p["name"], p["leads"], p["leads_with_amount"]) for p in d["pipelines"]] == [
        ("Sotuv", 1, 0), ("Ingliz tili", 1, 1)]

    r = client.get("/api/reports/export/", {"report": "forecast"})
    wb = load_workbook(BytesIO(r.content))
    assert ("Voronka", "Barcha voronkalar") in wb.worksheets[0].iter_rows(values_only=True, max_col=2)
    assert [row[0] for row in wb["Prognoz"].iter_rows(values_only=True)] == ["Voronka", "Sotuv", "Ingliz tili", "Jami"]
    r = client.get("/api/reports/export/", {"report": "forecast", "pipeline": other.id})
    info = load_workbook(BytesIO(r.content)).worksheets[0]
    assert ("Voronka", "Ingliz tili") in info.iter_rows(values_only=True, max_col=2)
