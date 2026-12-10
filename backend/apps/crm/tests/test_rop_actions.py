"""Kartochka TZ 2 va 10: yopilgan lidni qayta ochish, lidni o'chirish va dublikatlarni birlashtirish — faqat ROP."""
import pytest

from apps.activity.models import Note
from apps.crm.models import ContactPhone, EventKind, Lead, LeadEvent

pytestmark = pytest.mark.django_db


def _lose(client_for, rop, lead_id, funnel):
    res = client_for(rop).post(f"/api/leads/{lead_id}/move/", {
        "stage": funnel["stages"]["lost"].id, "loss_reason": funnel["refs"]["expensive"].id}, format="json")
    assert res.status_code == 200, res.data


def test_only_rop_reopens_closed_lead(client_for, rop, operator, funnel, new_lead):
    lead = new_lead(operator)
    _lose(client_for, rop, lead["id"], funnel)
    back = {"stage": funnel["stages"]["new"].id}
    res = client_for(operator).post(f"/api/leads/{lead['id']}/move/", back, format="json")
    assert res.status_code == 403
    assert client_for(rop).post(f"/api/leads/{lead['id']}/move/", back, format="json").status_code == 200


def test_delete_lead_only_rop(client_for, rop, operator, funnel, new_lead):
    lead = new_lead(operator)
    assert client_for(operator).delete(f"/api/leads/{lead['id']}/").status_code == 403
    assert client_for(rop).delete(f"/api/leads/{lead['id']}/").status_code == 204
    assert not Lead.objects.filter(pk=lead["id"]).exists()
    assert not ContactPhone.objects.filter(phone="+998901234567").exists()


def test_merge_keeps_both_histories(client_for, rop, operator, funnel, new_lead):
    a = new_lead(operator, phone="+998901111111")
    b = new_lead(operator, phone="+998902222222", name="Aziz 2")
    c = client_for(operator)
    c.patch(f"/api/leads/{a['id']}/", {"custom_data": {}}, format="json")
    c.patch(f"/api/leads/{b['id']}/", {"custom_data": {"budget": 900}}, format="json")
    c.post("/api/notes/", {"lead": b["id"], "text": "Ikkinchi liddagi izoh"}, format="json")

    assert c.post(f"/api/leads/{a['id']}/merge/", {"source": b["id"]}, format="json").status_code == 403
    res = client_for(rop).post(f"/api/leads/{a['id']}/merge/", {"source": b["id"]}, format="json")
    assert res.status_code == 200, res.data

    assert not Lead.objects.filter(pk=b["id"]).exists()
    target = Lead.objects.get(pk=a["id"])
    assert target.custom_data["budget"] == 900
    assert set(target.contact.phones.values_list("phone", flat=True)) == {"+998901111111", "+998902222222"}
    assert Note.objects.filter(lead=target, text="Ikkinchi liddagi izoh").exists()
    # ikkala lidning "Lid yaratildi" voqeasi va birlashtirish voqeasi shu lidda
    assert LeadEvent.objects.filter(lead=target, kind=EventKind.LEAD_CREATED).count() == 2
    merged = LeadEvent.objects.get(lead=target, kind=EventKind.LEAD_MERGED)
    assert merged.data["source_id"] == b["id"] and merged.data["filled"] == ["budget"]


def test_merge_with_itself_is_rejected(client_for, rop, operator, funnel, new_lead):
    a = new_lead(operator)
    res = client_for(rop).post(f"/api/leads/{a['id']}/merge/", {"source": a["id"]}, format="json")
    assert res.status_code == 400


def test_concurrent_edit_is_not_overwritten(client_for, rop, operator, funnel, new_lead):
    lead = new_lead(operator)
    url = f"/api/leads/{lead['id']}/"
    # ROP saqladi, operator esa eski (bo'sh) qiymatdan tahrir boshlagan edi
    assert client_for(rop).patch(url, {"custom_data": {"budget": 100}}, format="json").status_code == 200
    res = client_for(operator).patch(url, {"custom_data": {"budget": 200}, "base_custom_data": {"budget": None}},
                                     format="json")
    assert res.status_code == 409
    assert res.data["conflicts"] == {"budget": "100"}  # DRF xato tafsilotlarini matnga aylantiradi
    assert Lead.objects.get(pk=lead["id"]).custom_data["budget"] == 100
    ok = client_for(operator).patch(url, {"custom_data": {"budget": 200}, "base_custom_data": {"budget": 100}},
                                    format="json")
    assert ok.status_code == 200
