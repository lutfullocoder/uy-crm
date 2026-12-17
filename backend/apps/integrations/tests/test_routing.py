"""Integratsiya yo'nalishi: forma / Meta → voronka, kirish etapi, mas'ul."""
import pytest

from apps.accounts.models import Role
from apps.activity.models import Task
from apps.automation.models import Notification
from apps.configurator.models import Pipeline, Stage, StageKind, TaskType
from apps.crm.models import Lead
from apps.integrations import services
from apps.integrations.models import LeadForm, MetaPage

pytestmark = pytest.mark.django_db


@pytest.fixture
def two(db):
    TaskType.objects.create(name="Qo'ng'iroq")
    a = Pipeline.objects.create(name="Sotuv", order=0)
    b = Pipeline.objects.create(name="Kurs", order=1)
    st = {}
    for p in (a, b):
        st[p.id] = [Stage.objects.create(pipeline=p, name="Yangi", order=0),
                    Stage.objects.create(pipeline=p, name="Sinov darsi", order=1),
                    Stage.objects.create(pipeline=p, name="Rad etdi", order=2, kind=StageKind.LOST)]
    return a, b, st


def _submit(client, form, phone="+998901112233"):
    return client.post(f"/api/integrations/forms/{form.token}/submit/", {"phone": phone}, format="json")


def test_form_routes_to_pipeline_and_entry_stage(client_for, two):
    _, b, st = two
    form = LeadForm.objects.create(name="Kurs sahifasi", pipeline=b, stage=st[b.id][1])
    assert _submit(client_for(), form).status_code == 201
    lead = Lead.objects.get()
    assert lead.pipeline == b and lead.stage == st[b.id][1]


def test_form_with_fixed_responsible_skips_queue_even_off_hours(client_for, two, make_user):
    """Ish vaqti emas (sukut) — lekin aniq mas'ul belgilangan: lid darhol unga, qo'ng'iroq vazifasi bilan."""
    a, _, _ = two
    make_user(role=Role.OPERATOR)
    target = make_user(role=Role.OPERATOR)
    form = LeadForm.objects.create(name="VIP", pipeline=a, responsible=target)
    _submit(client_for(), form)
    lead = Lead.objects.get()
    assert lead.responsible == target
    assert Task.objects.get(lead=lead).responsible == target
    assert Notification.objects.filter(user=target).exists()


def test_unavailable_fixed_responsible_falls_back_to_team_queue(client_for, two, make_user, work_hours):
    a, _, _ = two
    away = make_user(role=Role.OPERATOR, accepts_leads=False)
    free = make_user(role=Role.OPERATOR)
    form = LeadForm.objects.create(name="VIP", pipeline=a, responsible=away)
    _submit(client_for(), form)
    assert Lead.objects.get().responsible == free


def test_archived_entry_stage_falls_back_to_first(client_for, two):
    a, _, st = two
    form = LeadForm.objects.create(name="Sayt", pipeline=a, stage=st[a.id][1])
    Stage.objects.filter(pk=st[a.id][1].pk).update(is_active=False)
    _submit(client_for(), form)
    assert Lead.objects.get().stage == st[a.id][0]


def test_returning_phone_keeps_its_pipeline_and_owner(client_for, two, make_user):
    a, b, st = two
    first = make_user(role=Role.OPERATOR)
    other = make_user(role=Role.OPERATOR)
    _submit(client_for(), LeadForm.objects.create(name="A", pipeline=a, responsible=first))
    _submit(client_for(), LeadForm.objects.create(name="B", pipeline=b, stage=st[b.id][1], responsible=other))
    lead = Lead.objects.get()
    assert lead.pipeline == a and lead.responsible == first and lead.repeat_count == 1


def test_stage_must_belong_to_selected_pipeline(client_for, rop, two):
    a, b, st = two
    c = client_for(rop)
    r = c.post("/api/integrations/forms/", {"name": "X", "pipeline": a.id, "stage": st[b.id][1].id}, format="json")
    assert r.status_code == 400 and "stage" in r.data
    r = c.post("/api/integrations/forms/", {"name": "X", "pipeline": a.id, "stage": st[a.id][2].id}, format="json")
    assert r.status_code == 400  # yopuvchi (LOST) etap kirish bo'la olmaydi
    r = c.post("/api/integrations/forms/", {"name": "X", "pipeline": a.id, "stage": st[a.id][1].id}, format="json")
    assert r.status_code == 201, r.data


def test_responsible_must_be_active_operator(client_for, rop, two, office):
    a, _, _ = two
    r = client_for(rop).post("/api/integrations/forms/", {"name": "X", "pipeline": a.id, "responsible": office.id},
                             format="json")
    assert r.status_code == 400 and "responsible" in r.data


def test_changing_pipeline_requires_matching_stage(client_for, rop, two):
    a, b, st = two
    form = LeadForm.objects.create(name="Sayt", pipeline=a, stage=st[a.id][1])
    r = client_for(rop).patch(f"/api/integrations/forms/{form.id}/", {"pipeline": b.id}, format="json")
    assert r.status_code == 400 and "stage" in r.data
    r = client_for(rop).patch(f"/api/integrations/forms/{form.id}/", {"pipeline": b.id, "stage": None}, format="json")
    assert r.status_code == 200


def test_meta_page_routes_lead(two, make_user, monkeypatch, settings):
    _, b, st = two
    target = make_user(role=Role.OPERATOR)
    page = MetaPage.objects.create(page_id="77", name="Kurs IG", access_token="t", pipeline=b, stage=st[b.id][1],
                                   responsible=target)
    monkeypatch.setattr(services, "graph_get", lambda *a, **k: {
        "field_data": [{"name": "phone_number", "values": ["+998 91 765 43 21"]}], "form_id": "F1"})
    from apps.integrations.models import MetaLead

    ml = MetaLead.objects.create(leadgen_id="L1", page_id=page.page_id)
    services.process_meta_lead(ml.id)
    lead = Lead.objects.get()
    assert (lead.pipeline, lead.stage, lead.responsible) == (b, st[b.id][1], target)
