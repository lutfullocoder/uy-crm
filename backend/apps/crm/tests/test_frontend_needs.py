"""frontend/BACKEND_TODO.md bandlari: frontend uchun qo'shilgan maydon va endpointlar."""
from datetime import timedelta
from decimal import Decimal

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone

from apps.accounts.models import Role
from apps.activity.models import Task
from apps.configurator.models import Pipeline, ReferenceItem, ReferenceKind, Script, Stage, StageKind, Tag
from apps.contracts import docx
from apps.contracts import services as contract_services
from apps.contracts.models import ContractStatus, ContractTemplate
from apps.crm.services import intake_lead
from apps.realty.models import Apartment, Building, DealStatus, Project
from apps.realty.services import create_booking, create_sale

pytestmark = pytest.mark.django_db


@pytest.fixture
def stages(db):
    p = Pipeline.objects.create(name="Sotuv")
    new = Stage.objects.create(pipeline=p, name="Yangi", order=0)
    won = Stage.objects.create(pipeline=p, name="Sotib oldi", order=1, kind=StageKind.WON)
    return p, new, won


def lead_of(user, phone, name="Mijoz", **kw):
    return intake_lead(phone=phone, name=name, responsible=user if user.role == Role.OPERATOR else None,
                       office_manager=user if user.role == Role.OFFICE_MANAGER else None, **kw)[0]


def task(lead, user, due):
    return Task.objects.create(lead=lead, responsible=user, created_by=user, due_at=due)


# ---------- lidlar ----------

def test_page_size_param_capped_at_200(stages, operator, client_for):
    for i in range(3):
        lead_of(operator, f"+99890000000{i}")
    c = client_for(operator)
    assert len(c.get("/api/leads/", {"page_size": 2}).json()["results"]) == 2
    assert c.get("/api/leads/", {"page_size": 500}).status_code == 200


def test_lead_name_and_future_task_flag(stages, operator, client_for):
    lead = lead_of(operator, "+998901111111", name="Aziz")
    now = timezone.now()
    task(lead, operator, now - timedelta(hours=2))  # muddati o'tgan
    row = client_for(operator).get(f"/api/leads/{lead.id}/").json()
    assert row["name"] == "Aziz" and row["has_open_task"] is True and row["has_future_task"] is False
    task(lead, operator, now + timedelta(days=1))
    assert client_for(operator).get(f"/api/leads/{lead.id}/").json()["has_future_task"] is True


def test_summary_is_plain_array(stages, operator, client_for):
    p, *_ = stages
    data = client_for(operator).get("/api/leads/summary/", {"pipeline": p.id}).json()
    assert isinstance(data, list) and len(data) == 2


def test_tag_counts_respect_visibility_and_filters(stages, operator, make_user, client_for):
    other = make_user(role=Role.OPERATOR)
    hot, cold, _off = (Tag.objects.create(name="Issiq"), Tag.objects.create(name="Sovuq"),
                       Tag.objects.create(name="Eski", is_active=False))
    mine = lead_of(operator, "+998902222221")
    mine.tags.add(hot, cold)
    lead_of(operator, "+998902222222", name="Boshqa").tags.add(hot)
    lead_of(other, "+998902222223").tags.add(hot)  # begona — sanalmaydi

    rows = client_for(operator).get("/api/leads/tag-counts/").json()
    assert {r["tag"]: r["count"] for r in rows} == {hot.id: 2, cold.id: 1}
    rows = client_for(operator).get("/api/leads/tag-counts/", {"q": "Boshqa"}).json()
    assert {r["tag"]: r["count"] for r in rows} == {hot.id: 1, cold.id: 0}


def test_pipeline_counts_open_leads_by_visibility(stages, operator, make_user, rop, client_for):
    first, _new, won = stages
    second = Pipeline.objects.create(name="Ingliz tili", order=1)
    Stage.objects.create(pipeline=second, name="Yangi", order=0)
    Pipeline.objects.create(name="Eski", order=2, is_active=False)
    other = make_user(role=Role.OPERATOR)
    lead_of(operator, "+998904444441")
    closed = lead_of(operator, "+998904444442")
    closed.stage, closed.closed_at = won, timezone.now()
    closed.save()
    lead_of(operator, "+998904444443", pipeline=second)
    lead_of(other, "+998904444444", pipeline=second)

    def counts(user):
        return [(r["pipeline"], r["open"]) for r in client_for(user).get("/api/leads/pipeline-counts/").json()]

    assert counts(operator) == [(first.id, 1), (second.id, 1)]
    assert counts(rop) == [(first.id, 1), (second.id, 2)]
    assert counts(make_user(role=Role.OPERATOR)) == [(first.id, 0), (second.id, 0)]


# ---------- vazifalar ----------

def test_task_counts_follow_responsible_param(stages, operator, make_user, rop, client_for):
    other = make_user(role=Role.OPERATOR)
    past = timezone.now() - timedelta(hours=1)
    task(lead_of(operator, "+998903333331"), operator, past)
    task(lead_of(other, "+998903333332"), other, past)
    lead_of(other, "+998903333333")  # vazifasiz

    c = client_for(rop)
    assert c.get("/api/tasks/counts/").json()["overdue"] == 0  # ROP o'zida yo'q
    all_ = c.get("/api/tasks/counts/", {"responsible": "all"}).json()
    assert all_["overdue"] == 2 and all_["leads_without_task"] == 1
    one = c.get("/api/tasks/counts/", {"responsible": other.id}).json()
    assert one["overdue"] == 1 and one["leads_without_task"] == 1
    # operator uchun parametr e'tiborsiz
    assert client_for(operator).get("/api/tasks/counts/", {"responsible": "all"}).json()["overdue"] == 1


# ---------- sozlamalar, teglar, skriptlar ----------

def test_settings_is_single_object(rop, client_for):
    data = client_for(rop).get("/api/config/settings/").json()
    assert isinstance(data, dict) and "payment_reminder_days" in data


def test_any_staff_can_create_tag_but_not_edit(operator, client_for):
    c = client_for(operator)
    r = c.post("/api/config/tags/", {"name": "VIP", "color": "#E5484D"}, format="json")
    assert r.status_code == 201
    again = c.post("/api/config/tags/", {"name": "vip"}, format="json")
    assert again.status_code == 200 and again.json()["id"] == r.json()["id"]
    assert c.patch(f"/api/config/tags/{r.json()['id']}/", {"name": "X"}, format="json").status_code == 403
    Tag.objects.create(name="Arxiv", is_active=False)
    assert c.post("/api/config/tags/", {"name": "Arxiv"}, format="json").status_code == 400


def test_scripts_rop_edits_everyone_reads(stages, rop, operator, client_for):
    _, new, won = stages
    r = client_for(rop).post("/api/config/scripts/", {"title": "Salomlashish", "body": "Assalomu alaykum..."},
                             format="json")
    assert r.status_code == 201
    Script.objects.create(title="Yangi uchun", body="...", stage=new)
    Script.objects.create(title="Sotuvdan keyin", body="...", stage=won)
    c = client_for(operator)
    assert c.post("/api/config/scripts/", {"title": "x", "body": "y"}, format="json").status_code == 403
    titles = {s["title"] for s in c.get("/api/config/scripts/", {"for_stage": new.id}).json()}
    assert titles == {"Salomlashish", "Yangi uchun"}


# ---------- dashboard ----------

def test_dashboard_by_source_has_id(stages, rop, operator, client_for):
    site = ReferenceItem.objects.create(kind=ReferenceKind.SOURCE, name="Sayt")
    lead_of(operator, "+998904444441", source=site)
    lead_of(operator, "+998904444442")
    rows = client_for(rop).get("/api/dashboard/").json()["leads"]["by_source"]
    assert {r["source_id"] for r in rows} == {site.id, None}


# ---------- shaxmatka va shartnoma ----------

@pytest.fixture
def realty(stages, office, operator, rop):
    project = Project.objects.create(name="Yangi Hayot")
    b = Building.objects.create(project=project, name="A blok", floors=9)
    apts = [Apartment.objects.create(building=b, floor=1, number=str(n), rooms=2, area=Decimal("60"),
                                     price_per_m2=Decimal("1000"), total_price=Decimal("60000"), currency="USD")
            for n in (1, 2)]
    lead = lead_of(office, "+998905555551", name="Dilshod")
    lead.contact.phones.update(is_primary=True)
    sale = create_sale(apts[0], lead, rop, price=Decimal("60000"))
    other_lead = lead_of(office, "+998905555552", name="Begona")
    booking = create_booking(apts[1], other_lead, office, amount=Decimal("100"))
    return {"building": b, "sale": sale, "booking": booking, "lead": lead}


def test_chessboard_deal_hides_foreign_client(realty, office, operator, client_for):
    url = f"/api/realty/buildings/{realty['building'].id}/chessboard/"
    units = {u["id"]: u for f in client_for(office).get(url).json()["floors"] for u in f["units"]}
    sale_unit = units[realty["sale"].apartment_id]["deal"]
    assert sale_unit["type"] == "sale" and sale_unit["contact_name"] == "Dilshod" and sale_unit["can_open"]
    assert units[realty["booking"].apartment_id]["deal"]["expires_at"] is not None

    units = {u["id"]: u for f in client_for(operator).get(url).json()["floors"] for u in f["units"]}
    deal = units[realty["sale"].apartment_id]["deal"]
    assert deal["can_open"] is False and deal["contact_name"] == "" and deal["lead_id"] is None


def test_contract_phone_and_cancel_flow(realty, office, rop, client_for):
    contract = contract_services.create_contract(realty["sale"], office, down_payment=Decimal("10000"), months=10)
    contract_services.sign_contract(contract, rop)
    c = client_for(office)
    row = c.get(f"/api/contracts/{contract.id}/").json()
    assert row["client_phone"] == "+998905555551" and row["totals"]["remaining"]

    r = c.post(f"/api/contracts/{contract.id}/cancel/", {"reason": "Mijoz voz kechdi"}, format="json")
    assert r.status_code == 200 and r.json()["cancel_requested"] is True and r.json()["status"] == "signed"

    client_for(rop).post(f"/api/realty/sales/{realty['sale'].id}/approve-cancel/")
    contract.refresh_from_db()
    realty["sale"].refresh_from_db()
    assert contract.status == ContractStatus.CANCELLED and realty["sale"].status == DealStatus.CANCELLED
    assert c.post(f"/api/contracts/{contract.id}/cancel/", {"reason": "yana"}, format="json").status_code == 400


def test_rop_cancels_contract_directly(realty, office, rop, client_for):
    contract = contract_services.create_contract(realty["sale"], office, down_payment=Decimal("0"), months=6)
    r = client_for(rop).post(f"/api/contracts/{contract.id}/cancel/", {"reason": "Xato"}, format="json")
    assert r.status_code == 200 and r.json()["status"] == "cancelled"


def test_operator_cannot_cancel_contract(realty, office, operator, rop, client_for):
    realty["lead"].responsible = operator
    realty["lead"].save(update_fields=["responsible"])
    contract = contract_services.create_contract(realty["sale"], office, down_payment=Decimal("0"), months=6)
    r = client_for(operator).post(f"/api/contracts/{contract.id}/cancel/", {"reason": "x"}, format="json")
    assert r.status_code == 403


def test_template_file_can_be_downloaded(rop, operator, client_for):
    data = docx.default_template()
    r = client_for(rop).post("/api/contract-templates/", {
        "name": "Asosiy", "file": SimpleUploadedFile("shablon.docx", data)}, format="multipart")
    assert r.status_code == 201 and r.json()["file_name"].endswith(".docx")
    tpl = ContractTemplate.objects.get()
    resp = client_for(operator).get(f"/api/contract-templates/{tpl.id}/file/")
    assert resp.status_code == 200 and b"".join(resp.streaming_content) == data
    assert isinstance(client_for(rop).get("/api/contract-templates/placeholders/").json(), list)


def test_contacts_list_includes_only_visible_leads(stages, operator, make_user, rop, client_for):
    other = make_user(role=Role.OPERATOR)
    mine = lead_of(operator, "+998901110001", name="Ikki lidli")
    theirs = lead_of(other, "+998901110002")
    theirs.contact = mine.contact
    theirs.save(update_fields=["contact"])

    rows = client_for(operator).get("/api/contacts/").json()["results"]
    row = next(r for r in rows if r["id"] == mine.contact_id)
    assert [x["id"] for x in row["leads"]] == [mine.id]
    assert row["leads"][0]["stage"]["name"] == "Yangi"

    rows = client_for(rop).get("/api/contacts/").json()["results"]
    row = next(r for r in rows if r["id"] == mine.contact_id)
    assert {x["id"] for x in row["leads"]} == {mine.id, theirs.id}
