"""Bir nechta voronka: yaratish (shablon / nusxa / bo'sh), jamoa bo'yicha taqsimlash, maydon ko'rinishi,
o'chirish qoidalari va lidni boshqa voronkaga ko'chirish."""
import pytest

from apps.accounts.models import Role
from apps.automation.models import Notification
from apps.configurator.models import CustomField, FieldType, Pipeline, Stage, StageKind, TaskType
from apps.configurator.services import fields_for_pipeline, missing_required_fields
from apps.crm.models import Lead, StageHistory
from apps.crm.services import intake_lead
from apps.integrations.models import LeadForm

pytestmark = pytest.mark.django_db


@pytest.fixture
def two(db):
    TaskType.objects.create(name="Qo'ng'iroq")
    a = Pipeline.objects.create(name="Sotuv", order=0)
    b = Pipeline.objects.create(name="Ijara", order=1)
    for p in (a, b):
        Stage.objects.create(pipeline=p, name="Yangi", order=0)
        Stage.objects.create(pipeline=p, name="Aloqa", order=1)
        Stage.objects.create(pipeline=p, name="Rad etdi", order=2, kind=StageKind.LOST)
    return a, b


def _phone(n):
    return f"+9989011{n:05d}"


# ---------- yaratish ----------

def test_rop_creates_blank_pipeline_with_open_won_lost(client_for, rop):
    r = client_for(rop).post("/api/config/pipelines/", {"name": "Kurs"}, format="json")
    assert r.status_code == 201, r.data
    kinds = [(s["name"], s["kind"], s["order"]) for s in r.data["stages"]]
    assert kinds == [("Yangi lid", "open", 0), ("Sotildi", "won", 1), ("Rad etdi", "lost", 2)]


def test_operator_cannot_create_pipeline(client_for, operator):
    assert client_for(operator).post("/api/config/pipelines/", {"name": "X"}, format="json").status_code == 403


def test_create_from_template_does_not_touch_existing_pipeline(client_for, rop, two):
    a, _ = two
    own = CustomField.objects.create(name="Mening maydonim", code="mine", field_type=FieldType.TEXT)
    before = list(a.stages.values_list("id", "name", "is_active"))
    r = client_for(rop).post("/api/config/pipelines/", {"name": "Kurslar", "template": "kurs"}, format="json")
    assert r.status_code == 201, r.data
    new = Pipeline.objects.get(pk=r.data["id"])
    assert new.stages.filter(kind=StageKind.OPEN).exists()
    assert list(a.stages.values_list("id", "name", "is_active")) == before  # eski voronka o'zgarmadi
    own.refresh_from_db()
    assert own.is_active  # boshqa maydonlar nofaol qilinmaydi (apply_preset dan farqi)
    # Shablon maydonlari faqat yangi voronkada ko'rinadi
    created = CustomField.objects.filter(pipelines=new)
    assert created.exists()
    assert not fields_for_pipeline(a.id).filter(id__in=created).exists()
    assert fields_for_pipeline(new.id).filter(id=own.id).exists()  # bog'lanmagan maydon — hammada


def test_copy_pipeline_copies_stages_team_and_field_links(client_for, rop, two, make_user):
    a, _ = two
    op = make_user(role=Role.OPERATOR)
    a.members.set([op])
    f = CustomField.objects.create(name="Xona", code="rooms", field_type=FieldType.TEXT)
    f.pipelines.set([a])
    first = a.stages.get(order=1)
    first.required_fields.set([f])
    r = client_for(rop).post("/api/config/pipelines/", {"name": "Nusxa", "copy_from": a.id}, format="json")
    assert r.status_code == 201, r.data
    new = Pipeline.objects.get(pk=r.data["id"])
    assert list(new.stages.order_by("order").values_list("name", flat=True)) == ["Yangi", "Aloqa", "Rad etdi"]
    assert list(new.members.all()) == [op]
    assert new.stages.get(name="Aloqa").required_fields.get() == f
    assert set(f.pipelines.all()) == {a, new}


# ---------- maydonlar ----------

def test_fields_endpoint_filters_by_pipeline(client_for, rop, two):
    a, b = two
    common = CustomField.objects.create(name="Izoh", code="memo", field_type=FieldType.TEXT)
    only_b = CustomField.objects.create(name="Muddat", code="term", field_type=FieldType.TEXT)
    only_b.pipelines.set([b])
    c = client_for(rop)
    codes_a = {f["code"] for f in c.get(f"/api/config/fields/?pipeline={a.id}").data}
    codes_b = {f["code"] for f in c.get(f"/api/config/fields/?pipeline={b.id}").data}
    assert codes_a == {"memo"} and codes_b == {"memo", "term"}
    assert common.id in {f["id"] for f in c.get("/api/config/fields/").data}


def test_always_required_field_of_other_pipeline_does_not_block(two):
    a, b = two
    f = CustomField.objects.create(name="Shartnoma", code="contract", field_type=FieldType.TEXT, is_required=True)
    f.pipelines.set([b])
    assert missing_required_fields(a.stages.get(order=1), {}) == []
    assert [m["code"] for m in missing_required_fields(b.stages.get(order=1), {})] == ["contract"]


def test_stage_cannot_require_field_hidden_in_its_pipeline(client_for, rop, two):
    a, b = two
    f = CustomField.objects.create(name="Muddat", code="term", field_type=FieldType.TEXT)
    f.pipelines.set([b])
    stage = a.stages.get(order=1)
    r = client_for(rop).patch(f"/api/config/stages/{stage.id}/", {"required_fields": [f.id]}, format="json")
    assert r.status_code == 400 and "required_fields" in r.data


# ---------- taqsimlash ----------

def test_lead_goes_only_to_pipeline_team(work_hours, two, make_user):
    a, b = two
    team_a = make_user(role=Role.OPERATOR)
    team_b = make_user(role=Role.OPERATOR)
    a.members.set([team_a])
    b.members.set([team_b])
    for i in range(4):
        intake_lead(phone=_phone(i), pipeline=b)
    assert set(Lead.objects.filter(pipeline=b).values_list("responsible", flat=True)) == {team_b.id}


def test_pipeline_without_team_uses_all_operators(work_hours, two, make_user):
    a, _ = two
    ops = [make_user(role=Role.OPERATOR) for _ in range(2)]
    for i in range(4):
        intake_lead(phone=_phone(i), pipeline=a)
    assert set(Lead.objects.values_list("responsible", flat=True)) == {o.id for o in ops}


def test_team_without_available_member_does_not_fall_back_to_everyone(work_hours, two, make_user, rop):
    a, b = two
    away = make_user(role=Role.OPERATOR, accepts_leads=False)
    make_user(role=Role.OPERATOR)  # jamoadan tashqarida
    b.members.set([away])
    lead, _ = intake_lead(phone=_phone(1), pipeline=b)
    lead.refresh_from_db()
    assert lead.responsible_id is None


def test_waiting_leads_of_other_pipelines_still_distributed(two, make_user, rop, monkeypatch):
    """Bir voronkada operator yo'qligi boshqa voronka lidlarini to'xtatmaydi."""
    from apps.automation import services

    a, b = two
    away = make_user(role=Role.OPERATOR, accepts_leads=False)
    free = make_user(role=Role.OPERATOR)
    a.members.set([away])
    b.members.set([free])
    intake_lead(phone=_phone(1), pipeline=a)  # ish vaqti emas — navbatda qoladi
    intake_lead(phone=_phone(2), pipeline=b)
    monkeypatch.setattr(services, "is_work_time", lambda now=None: True)
    assert services.distribute_waiting() == 1
    assert Lead.objects.get(pipeline=b).responsible == free
    assert Lead.objects.get(pipeline=a).responsible is None
    assert Notification.objects.filter(user=rop).exists()


def test_members_must_be_operators(client_for, rop, two, office):
    a, _ = two
    r = client_for(rop).patch(f"/api/config/pipelines/{a.id}/", {"members": [office.id]}, format="json")
    assert r.status_code == 400


# ---------- o'chirish ----------

def test_cannot_deactivate_pipeline_with_open_leads(client_for, rop, two):
    _, b = two
    intake_lead(phone=_phone(1), pipeline=b)
    r = client_for(rop).delete(f"/api/config/pipelines/{b.id}/")
    assert r.status_code == 400 and "ochiq lid" in str(r.data)
    b.refresh_from_db()
    assert b.is_active


def test_cannot_deactivate_last_pipeline(client_for, rop, two):
    a, b = two
    c = client_for(rop)
    assert c.delete(f"/api/config/pipelines/{b.id}/").status_code == 204
    r = c.delete(f"/api/config/pipelines/{a.id}/")
    assert r.status_code == 400 and "Oxirgi" in str(r.data)


def test_cannot_deactivate_pipeline_with_integration(client_for, rop, two):
    _, b = two
    LeadForm.objects.create(name="Sayt", pipeline=b)
    r = client_for(rop).delete(f"/api/config/pipelines/{b.id}/")
    assert r.status_code == 400 and "Sayt" in str(r.data)


# ---------- boshqa voronkaga ko'chirish ----------

def test_rop_moves_lead_to_other_pipeline_first_stage(client_for, rop, two):
    a, b = two
    lead, _ = intake_lead(phone=_phone(1), pipeline=a)
    r = client_for(rop).post(f"/api/leads/{lead.id}/change-pipeline/", {"pipeline": b.id}, format="json")
    assert r.status_code == 200, r.data
    lead.refresh_from_db()
    assert lead.pipeline == b and lead.stage == b.stages.get(order=0)
    assert StageHistory.objects.filter(lead=lead, note__contains="Sotuv → Ijara").exists()


def test_operator_cannot_move_lead_to_other_pipeline(client_for, operator, two):
    a, b = two
    lead, _ = intake_lead(phone=_phone(1), pipeline=a, responsible=operator)
    r = client_for(operator).post(f"/api/leads/{lead.id}/change-pipeline/", {"pipeline": b.id}, format="json")
    assert r.status_code == 403
    lead.refresh_from_db()
    assert lead.pipeline == a
