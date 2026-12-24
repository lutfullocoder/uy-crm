"""Excel'dan lid importi (TZ 3.5, 13) va ommaviy amallar: etap, vazifa (TZ 3.5)."""
import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from openpyxl import Workbook, load_workbook

from apps.accounts.models import Role
from apps.activity.models import Note, Task
from apps.configurator.models import Pipeline, Stage
from apps.crm.models import ContactPhone, Lead

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _xlsx(rows, header=("Telefon", "Ism", "Manba", "Mas'ul operator", "Etap", "Yo'qotish sababi", "Kelgan sana",
                        "Budjet")):
    wb = Workbook()
    ws = wb.active
    ws.append(list(header))
    for r in rows:
        ws.append(list(r))
    buf = io.BytesIO()
    wb.save(buf)
    return SimpleUploadedFile("lidlar.xlsx", buf.getvalue(), content_type=XLSX)


def _post(client, rows, dry_run=False, **kw):
    return client.post("/api/leads/import/", {"file": _xlsx(rows, **kw), "dry_run": dry_run}, format="multipart")


@pytest.fixture
def op(make_user):
    return make_user(role=Role.OPERATOR, username="dilnoza", first_name="Dilnoza", last_name="Karimova")


def test_import_only_rop(funnel, operator, client_for):
    assert _post(client_for(operator), [("901234567",)]).status_code == 403
    assert client_for(operator).get("/api/leads/import-template/").status_code == 403


def test_template_has_custom_field_columns(funnel, rop, client_for):
    res = client_for(rop).get("/api/leads/import-template/")
    assert res.status_code == 200
    header = [c.value for c in load_workbook(io.BytesIO(res.content)).active[1]]
    assert header[0] == "Telefon" and "Budjet" in header and "Kasbi" in header


def test_dry_run_saves_nothing(funnel, rop, client_for):
    res = _post(client_for(rop), [("901234567", "Aziz"), ("+998 93 111 22 33", "Vali")], dry_run=True)
    assert res.status_code == 200, res.data
    assert res.data["created"] == 2 and res.data["dry_run"] is True
    assert Lead.objects.count() == 0


def test_import_creates_leads_with_all_columns(funnel, rop, op, client_for):
    res = _post(client_for(rop), [
        ("901234567", "Aziz", "Instagram", "dilnoza", None, None, "2025-03-15", 80000),
        ("931112233", "Vali", "o'zi keldi", "Dilnoza Karimova", "Rad etdi", "Qimmat", None, None),
    ])
    assert res.status_code == 200, res.data
    assert res.data["created"] == 2
    a = Lead.objects.get(contact__phones__phone="+998901234567")
    assert a.source == funnel["refs"]["instagram"] and a.responsible == op
    assert a.stage == funnel["stages"]["new"] and a.custom_data == {"budget": 80000}
    assert a.created_at.date().isoformat() == "2025-03-15" and a.closed_at is None
    b = Lead.objects.get(contact__phones__phone="+998931112233")
    assert b.stage == funnel["stages"]["lost"] and b.loss_reason == funnel["refs"]["expensive"]
    assert b.closed_at is not None
    assert b.stage_history.get().note == "Excel'dan import"
    # Import taqsimlash va avtomatik vazifani ishga tushirmaydi
    assert not Task.objects.exists()


def test_import_goes_to_chosen_pipeline(funnel, rop, client_for):
    second = Pipeline.objects.create(name="Ingliz tili", order=5)
    first_stage = Stage.objects.create(pipeline=second, name="Ariza", order=0)
    test_stage = Stage.objects.create(pipeline=second, name="Sinov darsi", order=1)

    def post(rows, pipeline):
        return client_for(rop).post("/api/leads/import/", {"file": _xlsx(rows), "pipeline": pipeline.id},
                                    format="multipart")

    res = post([("901234567", "Aziz"), ("931112233", "Vali", None, None, "Sinov darsi")], second)
    assert res.status_code == 200, res.data
    assert {(lead.pipeline_id, lead.stage_id) for lead in Lead.objects.all()} == {
        (second.id, first_stage.id), (second.id, test_stage.id)}
    # Etap nomi tanlangan voronkadan qidiriladi, o'chirilgan voronka qabul qilinmaydi
    assert post([("941112233", "Ali", None, None, "Rad etdi")], second).status_code == 400
    second.is_active = False
    second.save()
    assert "pipeline" in post([("951112233", "Ali")], second).json()


def test_import_skips_existing_and_repeated_phones(funnel, rop, new_lead, client_for):
    new_lead(rop, phone="+998901234567")
    res = _post(client_for(rop), [("90 123 45 67", "Eski"), ("931112233", "Yangi"), ("+998931112233", "Takror")])
    assert res.status_code == 200, res.data
    assert res.data["created"] == 1
    assert [(s["row"], s["reason"]) for s in res.data["skipped"]] == [(2, "Bazada bor"), (4, "Faylda takror (3-qator)")]
    assert ContactPhone.objects.filter(phone="+998931112233").count() == 1
    assert Lead.objects.get(contact__phones__phone="+998901234567").contact.full_name == "Aziz"  # eskisi o'zgarmadi


def test_any_row_error_saves_nothing(funnel, rop, client_for):
    res = _post(client_for(rop), [
        ("901234567", "Aziz"),
        ("", "Raqamsiz"),
        ("931112233", "Vali", "Noma'lum manba"),
        ("941112233", "Sobir", None, None, None, None, None, "ko'p"),
        ("951112233", "Ali", None, None, "Yangi", "Qimmat"),
    ])
    assert res.status_code == 400
    rows = {e["row"]: e["error"] for e in res.data["errors"]}
    assert set(rows) == {3, 4, 5, 6}
    assert "Telefon" in rows[3] and "Manba" in rows[4] and "Qo'shimcha maydon" in rows[5]
    assert "yopilgan" in rows[6]
    assert Lead.objects.count() == 0


def test_import_requires_phone_column(funnel, rop, client_for):
    res = _post(client_for(rop), [("Aziz",)], header=("Ism",))
    assert res.status_code == 400 and "Telefon" in str(res.data["file"])


# ---------- ommaviy amallar ----------

def test_bulk_move_reports_leads_that_fail_stage_rules(funnel, rop, new_lead, client_for):
    ready = new_lead(rop, phone="+998901111111")
    not_ready = new_lead(rop, phone="+998902222222")
    Lead.objects.filter(id=ready["id"]).update(quality="qualified", custom_data={"budget": 50000})
    res = client_for(rop).post("/api/leads/bulk/", {"ids": [ready["id"], not_ready["id"]], "action": "move",
                                                     "stage": funnel["stages"]["contact"].id}, format="json")
    assert res.status_code == 200
    assert res.data["updated"] == 1
    assert [f["id"] for f in res.data["failed"]] == [not_ready["id"]]
    assert "Sifatli" in res.data["failed"][0]["detail"]
    assert Lead.objects.get(id=ready["id"]).stage == funnel["stages"]["contact"]
    assert Lead.objects.get(id=not_ready["id"]).stage == funnel["stages"]["new"]


def test_bulk_move_limited_to_visible_leads(funnel, make_user, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    theirs = new_lead(b, phone="+998902222222")
    res = client_for(a).post("/api/leads/bulk/", {"ids": [theirs["id"]], "action": "move",
                                                   "stage": funnel["stages"]["won"].id}, format="json")
    assert res.data == {"updated": 0, "failed": []}
    assert Lead.objects.get(id=theirs["id"]).stage == funnel["stages"]["new"]


def test_bulk_tasks_go_to_each_leads_responsible(funnel, rop, make_user, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    la, lb = new_lead(a, phone="+998901111111"), new_lead(b, phone="+998902222222")
    closed = new_lead(rop, phone="+998903333333")
    Lead.objects.filter(id=closed["id"]).update(stage=funnel["stages"]["lost"], closed_at="2026-01-01T10:00:00Z")
    payload = {"leads": [la["id"], lb["id"], closed["id"]], "text": "Qayta qo'ng'iroq", "due_preset": "tomorrow"}
    res = client_for(rop).post("/api/tasks/bulk/", payload, format="json")
    assert res.status_code == 200, res.data
    assert res.data["updated"] == 2 and [f["id"] for f in res.data["failed"]] == [closed["id"]]
    assert Task.objects.get(lead_id=la["id"]).responsible == a
    assert Task.objects.get(lead_id=lb["id"]).responsible == b


def test_bulk_tasks_by_operator_assigned_to_self(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    res = client_for(operator).post("/api/tasks/bulk/", {"leads": [lead["id"]], "due_preset": "1h"}, format="json")
    assert res.data["updated"] == 1
    assert Task.objects.filter(lead_id=lead["id"], responsible=operator).exists()


def test_notes_has_file_filter(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    c.post("/api/notes/", {"lead": lead["id"], "text": "oddiy"}, format="json")
    up = SimpleUploadedFile("pasport.jpg", b"\xff\xd8\xff\xe0rasm", content_type="image/jpeg")
    assert c.post("/api/notes/", {"lead": lead["id"], "attachment": up}, format="multipart").status_code == 201
    voice = SimpleUploadedFile("ovoz.webm", b"\x1aE\xdf\xa3", content_type="audio/webm;codecs=opus")
    assert c.post("/api/notes/", {"lead": lead["id"], "attachment": voice}, format="multipart").status_code == 201
    res = c.get("/api/notes/", {"lead": lead["id"], "has_file": "true"})
    items = res.data["results"] if isinstance(res.data, dict) else res.data
    assert sorted(n["kind"] for n in items) == ["image", "voice"]
    assert Note.objects.filter(lead_id=lead["id"]).count() == 3
