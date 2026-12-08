from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import Role
from apps.activity.models import Task
from apps.activity.services import resolve_due_preset
from apps.configurator.models import TaskType

pytestmark = pytest.mark.django_db


def make_task(client, lead_id, **extra):
    payload = {"lead": lead_id, "text": "Qayta qo'ng'iroq", "due_preset": "tomorrow", **extra}
    res = client.post("/api/tasks/", payload, format="json")
    assert res.status_code == 201, res.data
    return res.data


def test_due_presets():
    now = timezone.now()
    assert resolve_due_preset("15m", now) == now + timedelta(minutes=15)
    assert resolve_due_preset("1h", now) == now + timedelta(hours=1)
    tomorrow = timezone.localtime(resolve_due_preset("tomorrow", now))
    assert tomorrow.date() == timezone.localdate() + timedelta(days=1) and tomorrow.hour == 10
    assert resolve_due_preset("today", now) > now


def test_create_task_defaults_to_self(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    call = TaskType.objects.create(name="Qo'ng'iroq")
    task = make_task(client_for(operator), lead["id"], task_type=call.id)
    assert task["responsible"]["id"] == operator.id
    assert task["task_type"]["name"] == "Qo'ng'iroq" and task["is_overdue"] is False


def test_task_requires_due(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    res = client_for(operator).post("/api/tasks/", {"lead": lead["id"], "text": "x"}, format="json")
    assert res.status_code == 400


def test_task_due_cannot_be_past(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    past = (timezone.now() - timedelta(hours=1)).isoformat()
    res = client_for(operator).post("/api/tasks/", {"lead": lead["id"], "due_at": past}, format="json")
    assert res.status_code == 400


def test_operator_assigns_only_self_rop_anyone(funnel, operator, rop, make_user, new_lead, client_for):
    lead = new_lead(operator)
    other = make_user(role=Role.OPERATOR)
    res = client_for(operator).post("/api/tasks/", {"lead": lead["id"], "due_preset": "1h",
                                                    "responsible": other.id}, format="json")
    assert res.status_code == 403
    task = make_task(client_for(rop), lead["id"], responsible=operator.id)
    assert task["responsible"]["id"] == operator.id


def test_cannot_task_foreign_lead(funnel, make_user, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    lead = new_lead(a)
    res = client_for(b).post("/api/tasks/", {"lead": lead["id"], "due_preset": "1h"}, format="json")
    assert res.status_code == 404


def test_cannot_task_closed_lead(funnel, rop, new_lead, client_for):
    lead = new_lead(rop)
    c = client_for(rop)
    c.post(f"/api/leads/{lead['id']}/move/", {"stage": funnel["stages"]["won"].id}, format="json")
    assert c.post("/api/tasks/", {"lead": lead["id"], "due_preset": "1h"}, format="json").status_code == 400


def test_buckets(funnel, operator, new_lead, client_for, at):
    lead = new_lead(operator)
    c = client_for(operator)
    ids = {}
    for name in ("overdue", "today", "tomorrow", "later"):
        ids[name] = make_task(c, lead["id"])["id"]
    now = timezone.now()
    Task.objects.filter(id=ids["overdue"]).update(due_at=now - timedelta(minutes=5))
    Task.objects.filter(id=ids["today"]).update(due_at=min(now + timedelta(minutes=1), at(0, 23, 59)))
    Task.objects.filter(id=ids["tomorrow"]).update(due_at=at(1, 9))
    Task.objects.filter(id=ids["later"]).update(due_at=at(5, 9))
    for name, task_id in ids.items():
        res = c.get(f"/api/tasks/?bucket={name}")
        assert [t["id"] for t in res.data["results"]] == [task_id], name
    counts = c.get("/api/tasks/counts/").data
    assert counts == {"overdue": 1, "today": 1, "tomorrow": 1, "later": 1, "leads_without_task": 0}
    assert c.get("/api/tasks/?bucket=nomalum").status_code == 400


def test_calendar_range(funnel, operator, new_lead, client_for, at):
    lead = new_lead(operator)
    c = client_for(operator)
    t = make_task(c, lead["id"])
    Task.objects.filter(id=t["id"]).update(due_at=at(3, 11))
    frm, to = at(3, 0).isoformat(), at(4, 0).isoformat()
    res = c.get("/api/tasks/", {"due_from": frm, "due_to": to})
    assert [x["id"] for x in res.data["results"]] == [t["id"]]


def test_list_shows_only_my_tasks_rop_can_see_all(funnel, make_user, rop, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    make_task(client_for(a), new_lead(a, phone="+998901111111")["id"])
    make_task(client_for(b), new_lead(b, phone="+998902222222")["id"])
    assert client_for(a).get("/api/tasks/").data["count"] == 1
    assert client_for(rop).get("/api/tasks/").data["count"] == 0  # ROPning o'z vazifalari yo'q
    assert client_for(rop).get("/api/tasks/?responsible=all").data["count"] == 2
    assert client_for(rop).get(f"/api/tasks/?responsible={a.id}").data["count"] == 1
    assert client_for(a).get("/api/tasks/?responsible=all").data["count"] == 1  # operatorga ta'sir qilmaydi


def test_complete_requires_result_and_asks_next(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    task = make_task(c, lead["id"])
    assert c.post(f"/api/tasks/{task['id']}/complete/", {"result": "  "}, format="json").status_code == 400
    res = c.post(f"/api/tasks/{task['id']}/complete/", {"result": "Gaplashdik, ertaga keladi"}, format="json")
    assert res.status_code == 200
    assert res.data["lead_has_open_task"] is False
    assert res.data["task"]["completed_by"]["id"] == operator.id
    assert c.post(f"/api/tasks/{task['id']}/complete/", {"result": "x"}, format="json").status_code == 400
    assert c.patch(f"/api/tasks/{task['id']}/", {"text": "y"}, format="json").status_code == 400


def test_other_operator_cannot_complete(funnel, make_user, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    task = make_task(client_for(a), new_lead(a)["id"])
    res = client_for(b).post(f"/api/tasks/{task['id']}/complete/", {"result": "x"}, format="json")
    assert res.status_code == 404


def test_reschedule_with_preset(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    task = make_task(c, lead["id"], due_preset="15m")
    res = c.patch(f"/api/tasks/{task['id']}/", {"due_preset": "week"}, format="json")
    assert res.status_code == 200
    assert res.data["due_at"] > task["due_at"]


def test_tasks_cannot_be_deleted(funnel, operator, new_lead, client_for):
    task = make_task(client_for(operator), new_lead(operator)["id"])
    assert client_for(operator).delete(f"/api/tasks/{task['id']}/").status_code == 405


# ---------- lid bilan bog'liqlik ----------

def test_lead_shows_open_task_and_state(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    data = c.get(f"/api/leads/{lead['id']}/").data
    assert data["has_open_task"] is False and data["next_task_due"] is None
    assert c.get("/api/leads/?task_status=none").data["count"] == 1
    task = make_task(c, lead["id"])
    data = c.get(f"/api/leads/{lead['id']}/").data
    assert data["has_open_task"] is True and data["state"] == "in_work"
    assert data["next_task_due"] == task["due_at"]
    assert c.get("/api/leads/?task_status=none").data["count"] == 0
    assert c.get("/api/leads/?task_status=has").data["count"] == 1


def test_open_task_keeps_lead_out_of_stale(funnel, operator, new_lead, client_for):
    from apps.crm.models import Lead
    lead = new_lead(operator)
    make_task(client_for(operator), lead["id"])
    Lead.objects.filter(id=lead["id"]).update(last_activity_at=timezone.now() - timedelta(days=60))
    assert client_for(operator).get(f"/api/leads/{lead['id']}/").data["state"] == "in_work"


@pytest.fixture
def task_stage(funnel):
    from apps.configurator.models import Stage
    return Stage.objects.create(pipeline=funnel["pipeline"], name="Ko'tarmadi", order=1, requirements=["task"])


def test_move_requires_future_task(funnel, task_stage, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    res = c.post(f"/api/leads/{lead['id']}/move/", {"stage": task_stage.id}, format="json")
    assert res.status_code == 400 and "task" in res.data
    res = c.post(f"/api/leads/{lead['id']}/move/", {"stage": task_stage.id,
                                                    "task": {"due_preset": "1h", "text": "Qayta"}}, format="json")
    assert res.status_code == 200, res.data
    assert res.data["has_open_task"] is True


def test_overdue_task_does_not_satisfy_requirement(funnel, task_stage, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    task = make_task(c, lead["id"])
    Task.objects.filter(id=task["id"]).update(due_at=timezone.now() - timedelta(hours=1))
    assert c.post(f"/api/leads/{lead['id']}/move/", {"stage": task_stage.id}, format="json").status_code == 400


def test_failed_move_does_not_create_task(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    res = client_for(operator).post(f"/api/leads/{lead['id']}/move/", {
        "stage": funnel["stages"]["contact"].id, "task": {"due_preset": "1h"}}, format="json")
    assert res.status_code == 400  # sifat va budjet yo'q
    assert Task.objects.count() == 0


def test_note_requirement(funnel, operator, new_lead, client_for):
    from apps.configurator.models import Stage
    later = Stage.objects.create(pipeline=funnel["pipeline"], name="Keyinroq", order=1, requirements=["note"])
    lead = new_lead(operator)
    c = client_for(operator)
    c.post("/api/notes/", {"lead": lead["id"], "text": "eski izoh"}, format="json")
    from apps.crm.models import Lead
    Lead.objects.filter(id=lead["id"]).update(stage_changed_at=timezone.now())
    assert c.post(f"/api/leads/{lead['id']}/move/", {"stage": later.id}, format="json").status_code == 400
    res = c.post(f"/api/leads/{lead['id']}/move/", {"stage": later.id, "note": "Yanvarda qo'ng'iroq qilsin"},
                 format="json")
    assert res.status_code == 200
