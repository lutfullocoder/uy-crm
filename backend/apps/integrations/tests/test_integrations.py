import hashlib
import hmac
import json

import pytest

from apps.accounts.models import Role
from apps.configurator.models import Pipeline, ReferenceItem, ReferenceKind, Stage
from apps.crm.models import EventKind, Lead, LeadEvent
from apps.integrations import services
from apps.integrations.models import LeadForm, MetaLead, MetaLeadStatus, MetaPage

pytestmark = pytest.mark.django_db


@pytest.fixture
def funnel(db):
    p = Pipeline.objects.create(name="Sotuv")
    Stage.objects.create(pipeline=p, name="Yangi", order=0)
    return p


@pytest.fixture
def site_source(db):
    return ReferenceItem.objects.create(kind=ReferenceKind.SOURCE, name="Sayt formasi")


@pytest.fixture
def form(funnel, site_source):
    return LeadForm.objects.create(name="Bosh sahifa", source=site_source)


def submit(client, form, **data):
    return client.post(f"/api/integrations/forms/{form.token}/submit/", data, format="json")


# ---------- sayt formasi ----------

def test_site_form_creates_lead_with_utm(client_for, form, site_source):
    res = submit(client_for(), form, phone="90 123 45 67", name="Aziz", comment="2 xonali kerak",
                 utm_source="google", utm_campaign="dekabr", page_url="https://example.uz/",
                 fields={"rooms": "2"})
    assert res.status_code == 201 and res.data == {"ok": True}
    assert res["Access-Control-Allow-Origin"] == "*"
    lead = Lead.objects.get()
    assert lead.source == site_source and lead.campaign == "dekabr"
    assert lead.utm == {"utm_source": "google", "utm_campaign": "dekabr"}
    ev = LeadEvent.objects.get(lead=lead, kind=EventKind.FORM_SUBMITTED)
    assert ev.data["comment"] == "2 xonali kerak" and ev.data["fields"] == {"rooms": "2"}
    form.refresh_from_db()
    assert form.submissions == 1


def test_site_form_duplicate_phone_returns_same_lead(client_for, form):
    submit(client_for(), form, phone="+998901234567")
    submit(client_for(), form, phone="+998 90 123-45-67")
    lead = Lead.objects.get()
    assert lead.repeat_count == 1


def test_site_form_distributes_in_work_hours(client_for, form, work_hours, make_user):
    op = make_user(role=Role.OPERATOR)
    submit(client_for(), form, phone="+998901234567")
    assert Lead.objects.get().responsible == op


def test_site_form_bad_token_and_inactive(client_for, form):
    assert client_for().post("/api/integrations/forms/xxx/submit/", {"phone": "+998901234567"},
                             format="json").status_code == 404
    form.is_active = False
    form.save()
    assert submit(client_for(), form, phone="+998901234567").status_code == 404


def test_site_form_bad_phone(client_for, form):
    """Format talab qilinmaydi: tanilmagan raqam kiritilgandek saqlanadi, bo'sh raqam — rad etiladi."""
    res = submit(client_for(), form, phone="  ")
    assert res.status_code == 400 and not Lead.objects.exists()
    res = submit(client_for(), form, phone="Telegramdan  yozing")
    assert res.status_code == 201
    assert Lead.objects.get().contact.phones.get().phone == "Telegramdan yozing"
    submit(client_for(), form, phone="Telegramdan yozing")  # takror — yangi lid ochilmaydi
    assert Lead.objects.count() == 1


def test_site_form_honeypot(client_for, form):
    res = submit(client_for(), form, phone="+998901234567", website="http://spam")
    assert res.status_code == 201 and not Lead.objects.exists()


def test_site_form_throttled(client_for, form, monkeypatch):
    from rest_framework.throttling import ScopedRateThrottle

    monkeypatch.setattr(ScopedRateThrottle, "THROTTLE_RATES", {"lead_form": "2/min"})
    c = client_for()
    codes = [submit(c, form, phone=f"+99890123456{i}").status_code for i in range(3)]
    assert codes == [201, 201, 429]


def test_form_admin_rop_only(client_for, rop, operator, site_source, funnel):
    assert client_for(operator).get("/api/integrations/forms/").status_code == 403
    res = client_for(rop).post("/api/integrations/forms/", {"name": "Landing", "source": site_source.id},
                               format="json")
    assert res.status_code == 201 and len(res.data["token"]) > 20
    old = res.data["token"]
    res = client_for(rop).post(f"/api/integrations/forms/{res.data['id']}/regenerate-token/")
    assert res.data["token"] != old
    bad = ReferenceItem.objects.create(kind=ReferenceKind.REFUSE_REASON, name="Qimmat")
    assert client_for(rop).post("/api/integrations/forms/", {"name": "x", "source": bad.id},
                                format="json").status_code == 400


def test_form_delete_unused_removed_used_deactivated(client_for, rop, form):
    unused = LeadForm.objects.create(name="Bo'sh")
    assert client_for(rop).delete(f"/api/integrations/forms/{unused.id}/").status_code == 204
    assert not LeadForm.objects.filter(pk=unused.pk).exists()

    assert submit(client_for(), form, phone="+998901234567", name="Ali").status_code == 201
    assert client_for(rop).delete(f"/api/integrations/forms/{form.id}/").status_code == 204
    form.refresh_from_db()
    assert form.is_active is False
    assert submit(client_for(), form, phone="+998901234568").status_code == 404


# ---------- Meta ----------

@pytest.fixture
def meta(settings, funnel):
    settings.META_APP_SECRET = "app-secret"
    settings.META_VERIFY_TOKEN = "verify-me"
    src = ReferenceItem.objects.create(kind=ReferenceKind.SOURCE, name="Instagram target")
    return MetaPage.objects.create(page_id="111", name="Uy JK", access_token="page-token", source=src)


def leadgen_payload(leadgen_id="L1", page_id="111"):
    return {"object": "page", "entry": [{"id": page_id, "changes": [
        {"field": "leadgen", "value": {"leadgen_id": leadgen_id, "page_id": page_id, "form_id": "F1"}}]}]}


def post_signed(client, payload, secret="app-secret"):
    body = json.dumps(payload).encode()
    sig = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return client.generic("POST", "/api/integrations/meta/webhook/", body, content_type="application/json",
                          HTTP_X_HUB_SIGNATURE_256=sig)


GRAPH_LEAD = {"field_data": [{"name": "full_name", "values": ["Dilshod Karimov"]},
                             {"name": "phone_number", "values": ["+998 91 765 43 21"]},
                             {"name": "qaysi_xona", "values": ["3"]}],
              "campaign_name": "Qish aksiya", "ad_name": "Video 1", "form_id": "F1"}


def test_meta_verify_subscription(client_for, meta):
    url = "/api/integrations/meta/webhook/"
    ok = client_for().get(url, {"hub.mode": "subscribe", "hub.verify_token": "verify-me", "hub.challenge": "42"})
    assert ok.status_code == 200 and ok.content == b"42"
    bad = client_for().get(url, {"hub.mode": "subscribe", "hub.verify_token": "nope", "hub.challenge": "42"})
    assert bad.status_code == 403


def test_meta_webhook_creates_lead(client_for, meta, monkeypatch):
    calls = []

    def fake_graph(path, params, timeout=15):
        calls.append((path, params["access_token"]))
        return GRAPH_LEAD

    monkeypatch.setattr(services, "graph_get", fake_graph)
    res = post_signed(client_for(), leadgen_payload())
    assert res.status_code == 200
    assert calls == [("L1", "page-token")]
    lead = Lead.objects.get()
    assert lead.contact.full_name == "Dilshod Karimov" and lead.source == meta.source
    assert lead.campaign == "Qish aksiya" and lead.utm["ad_name"] == "Video 1"
    ev = LeadEvent.objects.get(lead=lead, kind=EventKind.FORM_SUBMITTED)
    assert ev.data["channel"] == "meta" and ev.data["fields"] == {"qaysi_xona": "3"}
    ml = MetaLead.objects.get()
    assert ml.status == MetaLeadStatus.DONE and ml.lead == lead
    # Meta bir xil leadgen'ni qayta yuborsa — takror lid ham, takror so'rov ham yo'q
    post_signed(client_for(), leadgen_payload())
    assert len(calls) == 1 and Lead.objects.count() == 1


def test_meta_bad_signature_rejected(client_for, meta, monkeypatch):
    monkeypatch.setattr(services, "graph_get", lambda *a, **k: GRAPH_LEAD)
    assert post_signed(client_for(), leadgen_payload(), secret="wrong").status_code == 403
    no_sig = client_for().post("/api/integrations/meta/webhook/", leadgen_payload(), format="json")
    assert no_sig.status_code == 403
    assert not MetaLead.objects.exists()


def test_meta_unknown_page_skipped(client_for, meta, monkeypatch):
    monkeypatch.setattr(services, "graph_get", lambda *a, **k: GRAPH_LEAD)
    post_signed(client_for(), leadgen_payload("L9", page_id="999"))
    assert MetaLead.objects.get().status == MetaLeadStatus.SKIPPED and not Lead.objects.exists()


def test_meta_graph_error_then_retry(client_for, rop, meta, monkeypatch):
    def down(*a, **k):
        raise services.MetaError("HTTP 500")

    monkeypatch.setattr(services, "graph_get", down)
    assert post_signed(client_for(), leadgen_payload()).status_code == 200  # Meta'ga baribir 200
    ml = MetaLead.objects.get()
    assert ml.status == MetaLeadStatus.FAILED and "500" in ml.error
    failed = client_for(rop).get("/api/integrations/meta/leads/?status=failed").data["results"]
    assert [x["id"] for x in failed] == [ml.id]
    monkeypatch.setattr(services, "graph_get", lambda *a, **k: GRAPH_LEAD)
    res = client_for(rop).post(f"/api/integrations/meta/leads/{ml.id}/retry/")
    assert res.data["status"] == "done" and Lead.objects.count() == 1


def test_meta_page_token_write_only(client_for, rop, meta):
    data = client_for(rop).get("/api/integrations/meta/pages/").data
    assert "access_token" not in data[0] and data[0]["has_token"] is True


def test_parse_field_data_first_last_name():
    phone, name, extra = services.parse_field_data([
        {"name": "first_name", "values": ["Ali"]}, {"name": "last_name", "values": ["Valiyev"]},
        {"name": "PHONE", "values": ["901234567"]}, {"name": "budjet", "values": ["50000"]}])
    assert (phone, name, extra) == ("901234567", "Ali Valiyev", {"budjet": "50000"})


def test_rop_created_lead_response_shows_auto_responsible(client_for, rop, work_hours, make_user, funnel):
    op = make_user(role=Role.OPERATOR)
    res = client_for(rop).post("/api/leads/", {"phone": "+998901234567"}, format="json")
    assert res.status_code == 201 and res.data["responsible"]["id"] == op.id
