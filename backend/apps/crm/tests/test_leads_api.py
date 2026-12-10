from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import Role
from apps.configurator.models import CompanySettings, CustomField, Tag
from apps.crm.models import Lead, StageHistory

pytestmark = pytest.mark.django_db


# ---------- yaratish va takror raqam ----------

def test_operator_creates_lead_assigned_to_self(funnel, operator, new_lead):
    data = new_lead(operator, phone="90 123 45 67", source=funnel["refs"]["instagram"].id)
    assert data["responsible"]["id"] == operator.id
    assert data["stage"]["name"] == "Yangi"
    assert data["contact"]["phones"] == ["+998901234567"]
    assert data["state"] == "new"
    assert StageHistory.objects.filter(lead_id=data["id"], from_stage=None).count() == 1


def test_duplicate_phone_attaches_to_existing_lead(funnel, operator, new_lead, client_for):
    first = new_lead(operator)
    res = client_for(operator).post("/api/leads/", {"phone": "+998 (90) 123-45-67"}, format="json")
    assert res.status_code == 200
    assert res.data["id"] == first["id"]
    assert res.data["repeat_count"] == 1 and res.data["state"] == "returned"
    assert Lead.objects.count() == 1


def test_duplicate_of_lost_lead_reopens_it(funnel, rop, new_lead, client_for):
    lead = new_lead(rop)
    c = client_for(rop)
    c.post(f"/api/leads/{lead['id']}/move/", {"stage": funnel["stages"]["lost"].id,
                                              "loss_reason": funnel["refs"]["expensive"].id}, format="json")
    res = c.post("/api/leads/", {"phone": "+998901234567"}, format="json")
    assert res.data["stage"]["name"] == "Yangi" and res.data["closed_at"] is None
    assert res.data["loss_reason"] is None


def test_duplicate_owned_by_other_operator_is_conflict(funnel, make_user, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    new_lead(a)
    res = client_for(b).post("/api/leads/", {"phone": "+998901234567"}, format="json")
    assert res.status_code == 409
    assert "lead_id" in res.data and "contact" not in res.data


def test_check_phone(funnel, make_user, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    lead = new_lead(a)
    res = client_for(b).get("/api/leads/check-phone/?phone=901234567")
    assert res.data["exists"] and res.data["lead_id"] == lead["id"]
    assert res.data["stage"] == "Yangi" and res.data["can_open"] is False
    assert client_for(b).get("/api/leads/check-phone/?phone=+998991112233").data["exists"] is False


def test_office_manager_walk_in_needs_source(funnel, office, client_for):
    c = client_for(office)
    assert c.post("/api/leads/", {"phone": "+998901234567"}, format="json").status_code == 400
    res = c.post("/api/leads/", {"phone": "+998901234567", "source": funnel["refs"]["walkin"].id}, format="json")
    assert res.status_code == 201
    assert res.data["office_manager"]["id"] == office.id and res.data["responsible"] is None


def test_source_must_be_source_kind(funnel, operator, client_for):
    res = client_for(operator).post("/api/leads/", {"phone": "+998901234567",
                                                    "source": funnel["refs"]["expensive"].id}, format="json")
    assert res.status_code == 400


def test_only_rop_sets_responsible_on_create(funnel, operator, rop, make_user, client_for):
    other = make_user(role=Role.OPERATOR)
    payload = {"phone": "+998901234567", "responsible": other.id}
    assert client_for(operator).post("/api/leads/", payload, format="json").status_code == 403
    res = client_for(rop).post("/api/leads/", payload, format="json")
    assert res.status_code == 201 and res.data["responsible"]["id"] == other.id


# ---------- ko'rinish ----------

def test_operator_sees_only_own_leads(funnel, make_user, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    lead_a = new_lead(a, phone="+998901111111")
    new_lead(b, phone="+998902222222")
    c = client_for(a)
    ids = [r["id"] for r in c.get("/api/leads/").data["results"]]
    assert ids == [lead_a["id"]]
    other_id = Lead.objects.exclude(id=lead_a["id"]).get().id
    assert c.get(f"/api/leads/{other_id}/").status_code == 404
    assert c.patch(f"/api/leads/{other_id}/", {"campaign": "x"}, format="json").status_code == 404
    assert c.post(f"/api/leads/{other_id}/move/", {"stage": funnel["stages"]["won"].id},
                  format="json").status_code == 404


def test_office_manager_sees_only_assigned(funnel, operator, office, new_lead, client_for):
    lead = new_lead(operator)
    assert client_for(office).get("/api/leads/").data["count"] == 0
    client_for(operator).patch(f"/api/leads/{lead['id']}/", {"office_manager": office.id}, format="json")
    assert client_for(office).get("/api/leads/").data["count"] == 1


def test_rop_sees_all(funnel, make_user, rop, new_lead, client_for):
    new_lead(make_user(role=Role.OPERATOR), phone="+998901111111")
    new_lead(make_user(role=Role.OPERATOR), phone="+998902222222")
    assert client_for(rop).get("/api/leads/").data["count"] == 2


def test_operator_does_not_see_office_fields(funnel, operator, office, rop, new_lead, client_for):
    lead = new_lead(operator)
    Lead.objects.filter(id=lead["id"]).update(custom_data={"budget": 5, "profession": "Shifokor"},
                                              office_manager=office)
    assert client_for(operator).get(f"/api/leads/{lead['id']}/").data["custom_data"] == {"budget": 5}
    assert client_for(office).get(f"/api/leads/{lead['id']}/").data["custom_data"]["profession"] == "Shifokor"


def test_operator_told_who_fills_office_field_for_stage(funnel, operator, new_lead, client_for):
    profession = CustomField.objects.get(code="profession")
    meeting = funnel["stages"]["meeting"]
    meeting.required_fields.set([profession])
    meeting.requirements = []
    meeting.save()
    lead = new_lead(operator)
    res = client_for(operator).post(f"/api/leads/{lead['id']}/move/", {"stage": meeting.id}, format="json")
    assert res.status_code == 400
    assert "Kasbi" in str(res.data["detail"]) and "Ofis menejeri" in str(res.data["detail"])


def test_feed_hides_office_field_changes_from_operator(funnel, operator, office, new_lead, client_for):
    lead = new_lead(operator)
    Lead.objects.filter(id=lead["id"]).update(office_manager=office)
    res = client_for(office).patch(f"/api/leads/{lead['id']}/",
                                   {"custom_data": {"profession": "Shifokor", "budget": 7}}, format="json")
    assert res.status_code == 200

    def changed(user):
        items = client_for(user).get(f"/api/leads/{lead['id']}/feed/").data["items"]
        return {i["data"]["data"].get("field") for i in items if i["type"] == "event"} - {None}

    assert {"cf:profession", "cf:budget"} <= changed(office)
    assert changed(operator) >= {"cf:budget"} and "cf:profession" not in changed(operator)


def test_contacts_follow_lead_visibility(funnel, make_user, new_lead, client_for, rop):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    new_lead(a, phone="+998901111111")
    new_lead(b, phone="+998902222222")
    assert client_for(a).get("/api/contacts/").data["count"] == 1
    assert client_for(rop).get("/api/contacts/").data["count"] == 2


# ---------- tahrirlash ----------

def test_operator_cannot_change_responsible(funnel, operator, make_user, new_lead, client_for):
    lead = new_lead(operator)
    other = make_user(role=Role.OPERATOR)
    res = client_for(operator).patch(f"/api/leads/{lead['id']}/", {"responsible": other.id}, format="json")
    assert res.status_code == 403


def test_operator_cannot_write_office_field(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    res = client_for(operator).patch(f"/api/leads/{lead['id']}/", {"custom_data": {"profession": "x"}},
                                     format="json")
    assert res.status_code == 403


def test_patch_merges_custom_data_and_sets_tags(funnel, operator, new_lead, client_for):
    lead = new_lead(operator, custom_data={"budget": 40000})
    hot = Tag.objects.create(name="Issiq")
    res = client_for(operator).patch(f"/api/leads/{lead['id']}/", {
        "name": "Aziz Karimov", "tags": [hot.id], "amount": "55000.50"}, format="json")
    assert res.status_code == 200, res.data
    assert res.data["contact"]["full_name"] == "Aziz Karimov"
    assert res.data["custom_data"] == {"budget": 40000}
    assert [t["name"] for t in res.data["tags"]] == ["Issiq"]
    assert res.data["amount"] == "55000.50"


def test_stage_cannot_be_patched_directly(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    res = client_for(operator).patch(f"/api/leads/{lead['id']}/", {"stage": funnel["stages"]["won"].id},
                                     format="json")
    assert Lead.objects.get(id=lead["id"]).stage.name == "Yangi"
    assert res.status_code == 200  # noma'lum maydon e'tiborsiz qoldiriladi


# ---------- etapga o'tish ----------

def test_move_blocked_until_required_filled(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    res = c.post(f"/api/leads/{lead['id']}/move/", {"stage": funnel["stages"]["contact"].id}, format="json")
    assert res.status_code == 400
    assert "budget" in res.data["custom_data"] and "quality" in res.data
    assert Lead.objects.get(id=lead["id"]).stage.name == "Yangi"

    res = c.post(f"/api/leads/{lead['id']}/move/", {
        "stage": funnel["stages"]["contact"].id, "quality": "qualified", "custom_data": {"budget": 50000},
    }, format="json")
    assert res.status_code == 200, res.data
    assert res.data["stage"]["name"] == "Aloqa" and res.data["state"] == "in_work"
    history = StageHistory.objects.filter(lead_id=lead["id"]).order_by("id")
    assert history.count() == 2 and history.last().seconds_in_previous is not None


def test_failed_move_does_not_save_partial_updates(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    client_for(operator).post(f"/api/leads/{lead['id']}/move/", {
        "stage": funnel["stages"]["contact"].id, "custom_data": {"budget": 1}}, format="json")
    assert Lead.objects.get(id=lead["id"]).custom_data == {}


def test_meeting_stage_needs_real_meeting_not_just_manager(funnel, operator, office, new_lead, client_for):
    """Ofis menejerini tanlash yetmaydi — aniq kun va soatli uchrashuv kerak (meetings moduli)."""
    lead = new_lead(operator)
    res = client_for(operator).post(f"/api/leads/{lead['id']}/move/", {"stage": funnel["stages"]["meeting"].id,
                                                                       "office_manager": office.id}, format="json")
    assert res.status_code == 400 and "meeting" in res.data


def test_office_manager_must_have_office_role(funnel, operator, make_user, new_lead, client_for):
    lead = new_lead(operator)
    res = client_for(operator).patch(f"/api/leads/{lead['id']}/", {"office_manager": operator.id},
                                     format="json")
    assert res.status_code == 400


def test_lost_needs_proper_reason_and_closes(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    c = client_for(operator)
    lost = funnel["stages"]["lost"].id
    assert c.post(f"/api/leads/{lead['id']}/move/", {"stage": lost}, format="json").status_code == 400
    wrong = c.post(f"/api/leads/{lead['id']}/move/", {"stage": lost,
                                                     "loss_reason": funnel["refs"]["instagram"].id}, format="json")
    assert wrong.status_code == 400
    res = c.post(f"/api/leads/{lead['id']}/move/", {"stage": lost, "loss_reason": funnel["refs"]["expensive"].id,
                                                   "loss_comment": "Narx baland"}, format="json")
    assert res.status_code == 200 and res.data["closed_at"] and res.data["state"] == "closed"


def test_move_to_other_pipeline_or_same_stage_rejected(funnel, rop, new_lead, client_for):
    from apps.configurator.models import Pipeline, Stage
    lead = new_lead(rop)
    foreign = Stage.objects.create(pipeline=Pipeline.objects.create(name="B"), name="X")
    c = client_for(rop)
    assert c.post(f"/api/leads/{lead['id']}/move/", {"stage": foreign.id}, format="json").status_code == 400
    assert c.post(f"/api/leads/{lead['id']}/move/", {"stage": funnel["stages"]["new"].id},
                  format="json").status_code == 400


def test_history_endpoint(funnel, rop, new_lead, client_for):
    lead = new_lead(rop)
    c = client_for(rop)
    c.post(f"/api/leads/{lead['id']}/move/", {"stage": funnel["stages"]["won"].id}, format="json")
    rows = c.get(f"/api/leads/{lead['id']}/history/").data
    assert [r["to_stage"]["name"] for r in rows] == ["Yangi", "Sotib oldi"]
    assert rows[1]["changed_by"]["id"] == rop.id


# ---------- holat va filtrlar ----------

def test_stale_state_uses_company_setting(funnel, operator, new_lead, client_for):
    lead = new_lead(operator)
    Lead.objects.filter(id=lead["id"]).update(last_activity_at=timezone.now() - timedelta(days=10))
    c = client_for(operator)
    assert c.get(f"/api/leads/{lead['id']}/").data["state"] == "in_work"
    CompanySettings.objects.update_or_create(pk=1, defaults={"stale_lead_days": 7})
    assert c.get(f"/api/leads/{lead['id']}/").data["state"] == "stale"
    assert c.get("/api/leads/?state=stale").data["count"] == 1
    assert c.get("/api/leads/?state=new").data["count"] == 0


def test_filters(funnel, rop, make_user, new_lead, client_for):
    op = make_user(role=Role.OPERATOR)
    hot = Tag.objects.create(name="Issiq")
    a = new_lead(rop, phone="+998901111111", name="Dilshod", custom_data={"budget": 30000})
    b = new_lead(rop, phone="+998935556677", name="Malika", custom_data={"budget": 80000},
                 responsible=op.id)
    c = client_for(rop)
    c.patch(f"/api/leads/{b['id']}/", {"tags": [hot.id]}, format="json")

    def ids(qs):
        res = c.get(f"/api/leads/?{qs}")
        assert res.status_code == 200, res.data
        return {r["id"] for r in res.data["results"]}

    assert ids("q=dilsh") == {a["id"]}
    assert ids("q=555 66") == {b["id"]}
    assert ids("cf_budget_min=50000") == {b["id"]}
    assert ids("cf_budget_max=50000") == {a["id"]}
    assert ids(f"tag={hot.id}") == {b["id"]}
    assert ids("responsible=none") == {a["id"]}
    assert ids(f"responsible={op.id}") == {b["id"]}
    assert ids(f"stage={funnel['stages']['new'].id}") == {a["id"], b["id"]}
    assert c.get("/api/leads/?cf_nomalum=1").status_code == 400


def test_summary_counts_and_sums(funnel, rop, new_lead, client_for):
    c = client_for(rop)
    a = new_lead(rop, phone="+998901111111")
    new_lead(rop, phone="+998902222222")
    c.patch(f"/api/leads/{a['id']}/", {"amount": "60000", "currency": "USD"}, format="json")
    rows = {r["stage"]: r for r in c.get(f"/api/leads/summary/?pipeline={funnel['pipeline'].id}").data}
    new_row = rows[funnel["stages"]["new"].id]
    assert new_row["count"] == 2 and new_row["amount_usd"] == "60000.00"
    assert rows[funnel["stages"]["won"].id]["count"] == 0


# ---------- ommaviy amallar, o'chirish ----------

def test_bulk_assign_only_rop(funnel, rop, operator, make_user, new_lead, client_for):
    target = make_user(role=Role.OPERATOR)
    lead = new_lead(operator)
    payload = {"ids": [lead["id"]], "action": "assign", "user": target.id}
    assert client_for(operator).post("/api/leads/bulk/", payload, format="json").status_code == 403
    assert client_for(rop).post("/api/leads/bulk/", payload, format="json").data == {"updated": 1}
    assert Lead.objects.get(id=lead["id"]).responsible == target


def test_bulk_assign_rejects_wrong_role(funnel, rop, office, new_lead, client_for):
    lead = new_lead(rop)
    res = client_for(rop).post("/api/leads/bulk/", {"ids": [lead["id"]], "action": "assign", "user": office.id},
                               format="json")
    assert res.status_code == 400


def test_bulk_tag_limited_to_visible(funnel, make_user, new_lead, client_for):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    mine = new_lead(a, phone="+998901111111")
    theirs = new_lead(b, phone="+998902222222")
    tag = Tag.objects.create(name="Issiq")
    res = client_for(a).post("/api/leads/bulk/", {"ids": [mine["id"], theirs["id"]], "action": "add_tag",
                                                  "tag": tag.id}, format="json")
    assert res.data == {"updated": 1}
    assert list(tag.leads.values_list("id", flat=True)) == [mine["id"]]


def test_lead_with_booking_cannot_be_deleted(funnel, rop, office, new_lead, client_for):
    """Kartochka TZ: lidni ROP o'chiradi, lekin bron/sotuv/shartnomasi bo'lsa — yo'q (pul tarixi yo'qolmasin)."""
    from decimal import Decimal

    from apps.realty import services as realty
    from apps.realty.models import Apartment, Building, Project

    lead = new_lead(rop)
    b = Building.objects.create(project=Project.objects.create(name="P"), name="A")
    apt = Apartment.objects.create(building=b, floor=1, number="1", rooms=1, area=40, price_per_m2=1,
                                   total_price=40)
    realty.create_booking(apt, Lead.objects.get(pk=lead["id"]), office, amount=Decimal(1))
    res = client_for(rop).delete(f"/api/leads/{lead['id']}/")
    assert res.status_code == 400
    assert Lead.objects.filter(pk=lead["id"]).exists()


def test_archiving_stage_moves_leads(funnel, rop, new_lead, client_for):
    lead = new_lead(rop)
    res = client_for(rop).post(f"/api/config/stages/{funnel['stages']['new'].id}/archive/",
                               {"move_to": funnel["stages"]["meeting"].id}, format="json")
    assert res.status_code == 200
    moved = Lead.objects.get(id=lead["id"])
    assert moved.stage == funnel["stages"]["meeting"]
    assert moved.stage_history.last().note == "Etap o'chirildi"


def test_deactivate_operator_transfers_leads(funnel, rop, operator, make_user, new_lead, client_for):
    lead = new_lead(operator)
    heir = make_user(role=Role.OPERATOR)
    res = client_for(rop).post(f"/api/users/{operator.id}/deactivate/", {"transfer_to": heir.id}, format="json")
    assert res.status_code == 200
    assert Lead.objects.get(id=lead["id"]).responsible == heir


def test_deactivate_without_transfer_unassigns(funnel, rop, operator, new_lead, client_for):
    lead = new_lead(operator)
    client_for(rop).post(f"/api/users/{operator.id}/deactivate/", {}, format="json")
    assert Lead.objects.get(id=lead["id"]).responsible is None


def test_add_phone_to_contact(funnel, operator, rop, new_lead, client_for):
    a = new_lead(operator, phone="+998901111111")
    new_lead(rop, phone="+998902222222")
    c = client_for(operator)
    cid = a["contact"]["id"]
    res = c.post(f"/api/contacts/{cid}/phones/", {"phone": "93 333 33 33"}, format="json")
    assert res.status_code == 200 and "+998933333333" in res.data["phones"]
    assert c.post(f"/api/contacts/{cid}/phones/", {"phone": "+998902222222"}, format="json").status_code == 409


def test_company_settings_rop_only(rop, operator, client_for):
    assert client_for(operator).patch("/api/config/settings/", {"stale_lead_days": 3},
                                      format="json").status_code == 403
    res = client_for(rop).patch("/api/config/settings/", {"stale_lead_days": 3}, format="json")
    assert res.status_code == 200 and res.data["stale_lead_days"] == 3
    assert client_for(operator).get("/api/config/settings/").data["stale_lead_days"] == 3
