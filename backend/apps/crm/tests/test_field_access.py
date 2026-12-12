"""Kartochka TZ 2 va 6: maydon turlari, formula, har rol uchun ruxsat (tahrirlaydi / ko'radi / yashirin)."""
import pytest

from apps.configurator.models import CustomField, FieldType

pytestmark = pytest.mark.django_db


def _patch(client_for, user, lead_id, data):
    return client_for(user).patch(f"/api/leads/{lead_id}/", {"custom_data": data}, format="json")


def test_new_field_types_are_validated(client_for, operator, funnel, new_lead):
    CustomField.objects.create(name="Izoh", code="about", field_type=FieldType.LONG_TEXT)
    CustomField.objects.create(name="Narx", code="price", field_type=FieldType.MONEY)
    CustomField.objects.create(name="Ish telefoni", code="work_phone", field_type=FieldType.PHONE)
    CustomField.objects.create(name="Sahifa", code="site", field_type=FieldType.URL)
    CustomField.objects.create(name="Tavsiya qilgan", code="referrer", field_type=FieldType.USER)
    lead = new_lead(operator)

    bad = _patch(client_for, operator, lead["id"], {"price": "abc", "site": "ftp://x", "referrer": 99999})
    assert bad.status_code == 400
    assert set(bad.data["custom_data"]) == {"price", "site", "referrer"}

    # Telefon formati talab qilinmaydi: tanilmagan qiymat kiritilgandek saqlanadi
    odd = _patch(client_for, operator, lead["id"], {"work_phone": "  12  "})
    assert odd.status_code == 200, odd.data
    assert odd.data["custom_data"]["work_phone"] == "12"

    ok = _patch(client_for, operator, lead["id"], {"about": "Uzun\nmatn", "price": "150000",
                                                    "work_phone": "90 123 45 67", "site": "https://uy.uz",
                                                    "referrer": operator.id})
    assert ok.status_code == 200, ok.data
    assert ok.data["custom_data"]["price"] == 150000
    assert ok.data["custom_data"]["work_phone"] == "+998901234567"
    assert ok.data["custom_data"]["referrer"] == operator.id


def test_formula_is_computed_and_read_only(client_for, rop, operator, funnel, new_lead):
    CustomField.objects.create(name="To'langan", code="paid", field_type=FieldType.MONEY)
    c = client_for(rop)
    bad = c.post("/api/config/fields/", {"name": "Qolgan", "code": "left", "field_type": "formula",
                                         "formula": "budget - nope"}, format="json")
    assert bad.status_code == 400 and "formula" in bad.data
    evil = c.post("/api/config/fields/", {"name": "X", "code": "x", "field_type": "formula",
                                          "formula": "__import__('os')"}, format="json")
    assert evil.status_code == 400
    res = c.post("/api/config/fields/", {"name": "Qolgan", "code": "left", "field_type": "formula",
                                         "formula": "budget - paid"}, format="json")
    assert res.status_code == 201, res.data

    lead = new_lead(operator)
    r = _patch(client_for, operator, lead["id"], {"budget": 1000})
    assert r.data["custom_data"]["left"] == 1000          # to'lanmagan qism 0 deb olinadi
    r = _patch(client_for, operator, lead["id"], {"paid": 250})
    assert r.data["custom_data"]["left"] == 750
    manual = _patch(client_for, rop, lead["id"], {"left": 1})
    assert manual.status_code == 400 and "left" in manual.data["custom_data"]


def test_per_role_access(client_for, rop, operator, office, funnel, new_lead):
    note = CustomField.objects.create(name="Ichki izoh", code="inner", field_type=FieldType.TEXT,
                                      access={"operator": "view", "office_manager": "hidden"})
    lead = new_lead(operator)
    assert _patch(client_for, rop, lead["id"], {"inner": "Muhim"}).status_code == 200

    # operator ko'radi, lekin yoza olmaydi
    res = client_for(operator).get(f"/api/leads/{lead['id']}/")
    assert res.data["custom_data"]["inner"] == "Muhim"
    assert _patch(client_for, operator, lead["id"], {"inner": "x"}).status_code == 403
    fields = {f["code"]: f for f in client_for(operator).get("/api/config/fields/").data}
    assert fields["inner"]["my_access"] == "view"
    assert "profession" not in fields  # ofis maydoni operatorga sukut bo'yicha yashirin

    # ofis menejeri uchun yashirin: ro'yxatda ham, lid javobida ham yo'q
    office_fields = {f["code"] for f in client_for(office).get("/api/config/fields/").data}
    assert "inner" not in office_fields
    assert note.access_for("office_manager") == "hidden"


def test_view_only_field_rejects_write(client_for, operator, funnel, new_lead):
    CustomField.objects.create(name="Chegirma", code="discount", field_type=FieldType.NUMBER,
                               access={"operator": "view"})
    lead = new_lead(operator)
    res = _patch(client_for, operator, lead["id"], {"discount": 5})
    assert res.status_code == 403


def test_office_field_can_be_opened_to_operator(client_for, rop, operator, funnel, new_lead):
    prof = CustomField.objects.get(code="profession")
    res = client_for(rop).patch(f"/api/config/fields/{prof.id}/", {"access": {"operator": "edit"}}, format="json")
    assert res.status_code == 200, res.data
    lead = new_lead(operator)
    assert _patch(client_for, operator, lead["id"], {"profession": "Shifokor"}).status_code == 200


def test_always_required_needs_operator_edit(client_for, rop, funnel):
    c = client_for(rop)
    res = c.post("/api/config/fields/", {"name": "Y", "code": "y", "field_type": "text", "is_required": True,
                                         "access": {"operator": "view"}}, format="json")
    assert res.status_code == 400 and "is_required" in res.data
    bad_access = c.post("/api/config/fields/", {"name": "Z", "code": "z", "field_type": "text",
                                                "access": {"rop": "hidden"}}, format="json")
    assert bad_access.status_code == 400 and "access" in bad_access.data


def test_archived_field_keeps_values(client_for, rop, operator, funnel, new_lead):
    lead = new_lead(operator)
    _patch(client_for, operator, lead["id"], {"budget": 500})
    CustomField.objects.filter(code="budget").update(is_active=False)
    res = client_for(rop).get(f"/api/leads/{lead['id']}/")
    assert res.data["custom_data"]["budget"] == 500
    # arxivlangan maydonga yozib bo'lmaydi
    assert _patch(client_for, operator, lead["id"], {"budget": 1}).status_code == 400
