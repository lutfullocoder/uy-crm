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


def test_site_form_rejects_empty_phone(client_for, form):
    res = submit(client_for(), form, phone="  ")
    assert res.status_code == 400 and "phone" in res.data
    assert not Lead.objects.exists()
    form.refresh_from_db()
    assert form.submissions == 0


@pytest.mark.parametrize(("raw", "saved"), [("+7 912 345 67 89", "+79123456789"),
                                            ("+996 550 37 12 37", "+996550371237")])
def test_site_form_accepts_foreign_phone(client_for, form, raw, saved):
    """B12: chet el raqami ("+" va 10–15 raqam) qabul qilinadi, "Raqamni tekshiring" tegi qo'yilmaydi."""
    assert submit(client_for(), form, phone=raw).status_code == 201
    lead = Lead.objects.get()
    assert lead.contact.phones.get().phone == saved
    assert not lead.tags.exists()


@pytest.mark.parametrize("phone", ["Islamov", "1234", "90 123 45", "79283915801", "+998 90 123 45 678"])
def test_site_form_keeps_unrecognized_phone_with_tag(client_for, form, phone):
    """B12: tanilmagan raqam rad etilmaydi — kiritilgandek saqlanadi, lid "Raqamni tekshiring" tegi bilan."""
    assert submit(client_for(), form, phone=phone).status_code == 201
    lead = Lead.objects.get()
    assert lead.contact.phones.get().phone == phone
    assert list(lead.tags.values_list("name", flat=True)) == [services.CHECK_PHONE_TAG]


def test_site_form_check_phone_tag_respects_rop(client_for, form):
    from apps.configurator.models import Tag
    Tag.objects.create(name=services.CHECK_PHONE_TAG, is_active=False)
    submit(client_for(), form, phone="Islamov")
    assert not Lead.objects.get().tags.exists()


def test_site_form_telegram_from_phone_field(client_for, form):
    from apps.configurator.models import CustomField, FieldType
    CustomField.objects.create(code="tg_username", name="Telegram username", field_type=FieldType.TEXT)
    submit(client_for(), form, phone="Telegramdan bog'lanishsin, @xvlls1")
    assert Lead.objects.get().custom_data["tg_username"] == "xvlls1"


@pytest.mark.parametrize("phone", ["90 123 45 67", "901234567", "998901234567", "+998 (90) 123-45-67"])
def test_site_form_normalizes_uz_phone(client_for, form, phone):
    assert submit(client_for(), form, phone=phone).status_code == 201
    assert Lead.objects.get().contact.phones.get().phone == "+998901234567"


def test_manual_intake_still_accepts_any_phone(form):
    """Qo'lda kiritish va import avvalgidek: tanilmagan raqam kiritilgandek saqlanadi."""
    from apps.crm.services import intake_lead
    lead, _ = intake_lead(phone="Telegramdan  yozing")
    assert lead.contact.phones.get().phone == "Telegramdan yozing"


def test_site_form_tags_and_telegram(client_for, form):
    from apps.configurator.models import CustomField, FieldType, Tag
    CustomField.objects.create(code="tg_username", name="Telegram username", field_type=FieldType.TEXT)
    t1, t2 = Tag.objects.create(name="Sotuv reel"), Tag.objects.create(name="Eski", is_active=False)
    form.tags.set([t1, t2])
    submit(client_for(), form, phone="+998901234567", telegram="https://t.me/aziz_uz")
    lead = Lead.objects.get()
    assert list(lead.tags.all()) == [t1]  # o'chirilgan teg qo'yilmaydi
    assert lead.custom_data["tg_username"] == "aziz_uz"
    assert LeadEvent.objects.filter(lead=lead, kind=EventKind.TAG_ADDED).count() == 1
    # qayta arizada teg takrorlanmaydi, Telegram username ustidan yozilmaydi
    submit(client_for(), form, phone="+998901234567", telegram="@boshqa")
    lead.refresh_from_db()
    assert lead.tags.count() == 1 and lead.custom_data["tg_username"] == "aziz_uz"
    assert LeadEvent.objects.filter(lead=lead, kind=EventKind.TAG_ADDED).count() == 1


@pytest.mark.parametrize("raw,expected", [("@ali_99", "ali_99"), ("t.me/ali_99", "ali_99"),
                                          ("123456789", "123456789"), ("ali vali", ""), ("@a", "")])
def test_clean_telegram(raw, expected):
    assert services.clean_telegram(raw) == expected


def test_site_form_repeat_adds_note_and_task(client_for, form, make_user):
    from apps.activity.models import Note, Task
    op = make_user(role=Role.OPERATOR)
    submit(client_for(), form, phone="+998901234567")
    lead = Lead.objects.get()
    lead.responsible = op
    lead.save()
    submit(client_for(), form, phone="+998 90 123 45 67")
    assert Lead.objects.count() == 1
    note = Note.objects.get(lead=lead)
    assert note.text.startswith("Qayta ariza qoldirdi: «Bosh sahifa»") and note.author is None
    task = Task.objects.get(lead=lead)
    assert task.responsible == op and "Qayta ariza" in task.text and task.completed_at is None


def test_site_form_repeat_without_owner_only_note(client_for, form):
    from apps.activity.models import Note, Task
    submit(client_for(), form, phone="+998901234567")
    submit(client_for(), form, phone="+998901234567")
    assert Note.objects.count() == 1 and not Task.objects.exists()


def test_form_tags_must_be_active(client_for, rop, site_source):
    from apps.configurator.models import Tag
    off = Tag.objects.create(name="Eski", is_active=False)
    res = client_for(rop).post("/api/integrations/forms/", {"name": "F", "source": site_source.id,
                                                          "tags": [off.id]}, format="json")
    assert res.status_code == 400 and "tags" in res.data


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
