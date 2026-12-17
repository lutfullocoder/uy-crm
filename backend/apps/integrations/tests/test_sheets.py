"""Google Sheets: Apps Script qatorlarni paket bilan yuboradi, ustunlar formadagi moslash bo'yicha."""
import pytest

from apps.configurator.models import CustomField, FieldType, Pipeline, Stage
from apps.crm.models import EventKind, Lead, LeadEvent
from apps.integrations.models import FormChannel, LeadForm

pytestmark = pytest.mark.django_db

MAP = {"Telefon raqam": "phone", "Ismingiz": "name", "Kurs": "cf:course", "Izoh": "comment", "Vaqt": "skip"}


@pytest.fixture
def sheet(db):
    p = Pipeline.objects.create(name="Kurs")
    Stage.objects.create(pipeline=p, name="Yangi", order=0)
    CustomField.objects.create(name="Kurs", code="course", field_type=FieldType.TEXT)
    return LeadForm.objects.create(name="Jadval", channel=FormChannel.SHEETS, field_map=MAP, pipeline=p)


def send(client, form, rows):
    return client.post(f"/api/integrations/forms/{form.token}/rows/", {"rows": rows}, format="json")


def row(n, **cells):
    return {"external_id": f"sheet1:{n}", "row": cells}


def test_rows_create_leads_with_mapping(client_for, sheet):
    r = send(client_for(), sheet, [
        row(2, **{"Telefon raqam": "90 111 22 33", "Ismingiz": "Aziz", "Kurs": "Pishiriq", "Izoh": "kechqurun",
                  "Vaqt": "17.12.2026", "Shahar": "Toshkent"}),
        row(3, **{"Telefon raqam": "+998 91 222 33 44"}),
    ])
    assert r.status_code == 200
    assert [x["status"] for x in r.data["results"]] == ["ok", "ok"]
    lead = Lead.objects.get(contact__full_name="Aziz")
    assert lead.custom_data == {"course": "Pishiriq"} and lead.pipeline == sheet.pipeline
    ev = LeadEvent.objects.get(lead=lead, kind=EventKind.FORM_SUBMITTED)
    assert ev.data["comment"] == "kechqurun" and ev.data["fields"] == {"Shahar": "Toshkent"}  # Vaqt — skip
    assert ev.data["external_id"] == "sheet1:2"


def test_same_row_twice_is_not_processed_again(client_for, sheet):
    data = [row(2, **{"Telefon raqam": "90 111 22 33"})]
    send(client_for(), sheet, data)
    r = send(client_for(), sheet, data)
    assert r.data["results"][0]["status"] == "duplicate"
    lead = Lead.objects.get()
    assert lead.repeat_count == 0  # «qayta ariza» deb sanalmadi


def test_row_without_phone_reported_not_fatal(client_for, sheet):
    r = send(client_for(), sheet, [row(2, Ismingiz="Telefonsiz"), row(3, **{"Telefon raqam": "90 111 22 33"})])
    assert [x["status"] for x in r.data["results"]] == ["error", "ok"]
    assert "Telefon" in r.data["results"][0]["error"]


def test_bad_custom_value_skipped_lead_still_created(client_for, sheet):
    CustomField.objects.create(name="Yosh", code="age", field_type=FieldType.NUMBER)
    sheet.field_map = {**MAP, "Yoshi": "cf:age"}
    sheet.save()
    send(client_for(), sheet, [row(2, **{"Telefon raqam": "90 111 22 33", "Yoshi": "yigirma"})])
    assert Lead.objects.get().custom_data.get("age") is None


def test_header_matching_ignores_case_and_spaces(client_for, sheet):
    send(client_for(), sheet, [row(2, **{"  telefon RAQAM ": "90 111 22 33"})])
    assert Lead.objects.count() == 1


def test_site_form_has_no_rows_endpoint(client_for, sheet):
    site = LeadForm.objects.create(name="Sayt")
    assert send(client_for(), site, [row(2, **{"Telefon raqam": "90 111 22 33"})]).status_code == 404


def test_sheets_form_requires_phone_column(client_for, rop):
    r = client_for(rop).post("/api/integrations/forms/", {"name": "J", "channel": "sheets",
                                                         "field_map": {"Ism": "name"}}, format="json")
    assert r.status_code == 400 and "field_map" in r.data


def test_field_map_rejects_unknown_target_and_duplicates(client_for, rop):
    c = client_for(rop)
    r = c.post("/api/integrations/forms/", {"name": "J", "channel": "sheets",
                                            "field_map": {"Tel": "phone", "X": "password"}}, format="json")
    assert r.status_code == 400
    r = c.post("/api/integrations/forms/", {"name": "J", "channel": "sheets",
                                            "field_map": {"Tel": "phone", "Tel2": "phone"}}, format="json")
    assert r.status_code == 400
    r = c.post("/api/integrations/forms/", {"name": "J", "channel": "sheets",
                                            "field_map": {"Tel": "phone", "Ism": "name"}}, format="json")
    assert r.status_code == 201 and r.data["rows_url"].endswith("/rows/")
