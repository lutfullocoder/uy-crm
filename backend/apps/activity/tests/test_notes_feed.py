import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.accounts.models import Role
from apps.activity.models import Note
from apps.configurator.models import Tag
from apps.crm.models import EventKind, LeadEvent

pytestmark = pytest.mark.django_db


def test_note_text_and_validation(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    assert c.post("/api/notes/", {"lead": lead["id"], "text": "  "}, format="json").status_code == 400
    res = c.post("/api/notes/", {"lead": lead["id"], "text": "Ertaga keladi"}, format="json")
    assert res.status_code == 201 and res.data["kind"] == "text" and res.data["file_url"] is None
    assert c.get(f"/api/leads/{lead['id']}/").data["state"] == "in_work"


def test_note_on_foreign_lead_404(funnel, make_user, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    lead = new_lead(a)
    assert client_for(b).post("/api/notes/", {"lead": lead["id"], "text": "x"}, format="json").status_code == 404


def test_file_upload_and_protected_download(funnel, make_user, rop, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    lead = new_lead(a)
    img = SimpleUploadedFile("pasport.png", b"\x89PNG fake", content_type="image/png")
    res = client_for(a).post("/api/notes/", {"lead": lead["id"], "attachment": img}, format="multipart")
    assert res.status_code == 201, res.data
    assert res.data["kind"] == "image" and res.data["file_name"] == "pasport.png"
    url = res.data["file_url"]
    ok = client_for(a).get(url)
    assert ok.status_code == 200 and b"".join(ok.streaming_content) == b"\x89PNG fake"
    assert client_for(b).get(url).status_code == 404
    assert client_for(rop).get(url).status_code == 200


def test_file_size_limit(funnel, operator, new_lead, client_for, settings):
    settings.NOTE_MAX_UPLOAD_MB = 0
    lead = new_lead(operator)
    f = SimpleUploadedFile("a.pdf", b"x" * 10, content_type="application/pdf")
    res = client_for(operator).post("/api/notes/", {"lead": lead["id"], "attachment": f}, format="multipart")
    assert res.status_code == 400


def test_edit_only_by_author_keeps_history(funnel, operator, rop, new_lead, client_for):
    lead = new_lead(operator)
    note = client_for(operator).post("/api/notes/", {"lead": lead["id"], "text": "birinchi"}, format="json").data
    assert client_for(rop).patch(f"/api/notes/{note['id']}/", {"text": "x"}, format="json").status_code == 403
    res = client_for(operator).patch(f"/api/notes/{note['id']}/", {"text": "ikkinchi"}, format="json")
    assert res.data["text"] == "ikkinchi" and res.data["edited_at"]
    revs = client_for(rop).get(f"/api/notes/{note['id']}/revisions/").data
    assert [r["text"] for r in revs] == ["birinchi"]


def test_pin_and_no_delete(funnel, operator, rop, new_lead, client_for):
    lead = new_lead(operator)
    note = client_for(operator).post("/api/notes/", {"lead": lead["id"], "text": "Muhim"}, format="json").data
    assert client_for(rop).patch(f"/api/notes/{note['id']}/", {"is_pinned": True},
                                 format="json").data["is_pinned"] is True
    assert client_for(operator).delete(f"/api/notes/{note['id']}/").status_code == 405
    assert Note.objects.filter(id=note["id"]).exists()


def test_mentions(funnel, operator, office, make_user, new_lead, client_for):
    lead = new_lead(operator)
    gone = make_user(is_active=False)
    c = client_for(operator)
    bad = c.post("/api/notes/", {"lead": lead["id"], "text": "@x", "mentions": [gone.id]}, format="json")
    assert bad.status_code == 400
    res = c.post("/api/notes/", {"lead": lead["id"], "text": "@Aziz qarang", "mentions": [office.id]},
                 format="json")
    assert [m["id"] for m in res.data["mentions"]] == [office.id]


def test_notes_list_requires_lead(funnel, operator, client_for):
    assert client_for(operator).get("/api/notes/").status_code == 400


# ---------- voqealar va lenta ----------

def test_events_logged_for_changes(funnel, rop, operator, new_lead, client_for):
    lead = new_lead(rop, custom_data={"budget": 10})
    hot = Tag.objects.create(name="Issiq")
    c = client_for(rop)
    c.patch(f"/api/leads/{lead['id']}/", {"custom_data": {"budget": 20}, "tags": [hot.id],
                                          "responsible": operator.id, "amount": "100"}, format="json")
    c.patch(f"/api/leads/{lead['id']}/", {"tags": []}, format="json")
    c.post(f"/api/leads/{lead['id']}/move/", {"stage": funnel["stages"]["won"].id}, format="json")
    kinds = list(LeadEvent.objects.filter(lead_id=lead["id"]).values_list("kind", flat=True))
    assert kinds[0] == EventKind.LEAD_CREATED
    for k in (EventKind.FIELD_CHANGED, EventKind.TAG_ADDED, EventKind.TAG_REMOVED,
              EventKind.RESPONSIBLE_CHANGED, EventKind.STAGE_CHANGED):
        assert k in kinds
    cf = LeadEvent.objects.get(lead_id=lead["id"], kind=EventKind.FIELD_CHANGED, data__field="cf:budget")
    assert cf.data["old"] == 10 and cf.data["new"] == 20 and cf.actor_id == rop.id


def test_unchanged_values_not_logged(funnel, rop, new_lead, client_for):
    lead = new_lead(rop, custom_data={"budget": 10})
    client_for(rop).patch(f"/api/leads/{lead['id']}/", {"custom_data": {"budget": 10}, "name": "Aziz"},
                          format="json")
    assert not LeadEvent.objects.filter(kind=EventKind.FIELD_CHANGED).exists()


def test_failed_move_logs_nothing(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    client_for(operator).post(f"/api/leads/{lead['id']}/move/", {
        "stage": funnel["stages"]["contact"].id, "amount": "5"}, format="json")
    assert list(LeadEvent.objects.filter(lead_id=lead["id"]).values_list("kind", flat=True)) == [
        EventKind.LEAD_CREATED]


def test_feed_merges_and_pages(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    note = c.post("/api/notes/", {"lead": lead["id"], "text": "Izoh", "is_pinned": True}, format="json").data
    c.post("/api/tasks/", {"lead": lead["id"], "due_preset": "1h", "text": "Qo'ng'iroq"}, format="json")
    feed = c.get(f"/api/leads/{lead['id']}/feed/").data
    types = [i["type"] for i in feed["items"]]
    assert sorted(types) == ["event", "note", "task"]  # note_added / task_created voqealari takrorlanmaydi
    assert feed["pinned"][0]["id"] == note["id"]
    assert feed["next_before"] is None

    first = c.get(f"/api/leads/{lead['id']}/feed/?limit=2").data
    assert len(first["items"]) == 2 and first["next_before"]
    rest = c.get(f"/api/leads/{lead['id']}/feed/", {"limit": 2, "before": first["next_before"]}).data
    assert [i["type"] for i in rest["items"]] == ["event"]


def test_feed_forbidden_for_foreign_lead(funnel, make_user, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    lead = new_lead(a)
    assert client_for(b).get(f"/api/leads/{lead['id']}/feed/").status_code == 404


def test_feed_filter(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    c.post("/api/notes/", {"lead": lead["id"], "text": "Izoh"}, format="json")
    c.post("/api/tasks/", {"lead": lead["id"], "due_preset": "1h"}, format="json")
    LeadEvent.objects.create(lead_id=lead["id"], kind=EventKind.CALL, data={"direction": "inbound"})
    url = f"/api/leads/{lead['id']}/feed/"
    kinds = lambda only: [(i["type"], i["data"].get("kind")) for i in c.get(url, {"only": only}).data["items"]]  # noqa: E731
    assert kinds("notes") and all(t == "note" for t, _ in kinds("notes"))
    assert all(t == "task" for t, _ in kinds("tasks")) and kinds("tasks")
    assert kinds("calls") == [("event", "call")]
    assert kinds("system") and all(t == "event" and k != "call" for t, k in kinds("system"))
    assert c.get(url, {"only": "x"}).status_code == 400
