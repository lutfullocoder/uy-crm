import time
from datetime import datetime, timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import Role
from apps.activity.models import Task
from apps.automation.models import Notification, NotificationKind
from apps.configurator.models import Pipeline, ReferenceItem, ReferenceKind, Stage, TaskType
from apps.crm.models import EventKind, Lead, LeadEvent
from apps.crm.services import intake_lead
from apps.telephony import pbx
from apps.telephony.models import Call, CallStatus

pytestmark = pytest.mark.django_db
TOKEN = "pbx-secret-token"
URL = f"/api/telephony/onlinepbx/{TOKEN}/"


@pytest.fixture(autouse=True)
def pbx_settings(settings):
    settings.ONLINEPBX_WEBHOOK_TOKEN = TOKEN
    settings.ONLINEPBX_DOMAIN = "test.onpbx.ru"
    settings.ONLINEPBX_API_KEY = "api-key"


@pytest.fixture
def funnel(db):
    p = Pipeline.objects.create(name="Sotuv")
    TaskType.objects.create(name="Qo'ng'iroq")
    ReferenceItem.objects.create(kind=ReferenceKind.SOURCE, name="Kiruvchi qo'ng'iroq")
    return {"new": Stage.objects.create(pipeline=p, name="Yangi", order=0)}


@pytest.fixture
def agent(make_user):
    return make_user(role=Role.OPERATOR, pbx_extension="101")


@pytest.fixture
def lead(funnel, agent):
    lead = intake_lead(phone="+998901112233", name="Aziz")[0]
    lead.responsible = agent
    lead.save(update_fields=["responsible"])
    return lead


def hook(client_for, **fields):
    base = {"uuid": "u-1", "direction": "inbound", "caller": "998901112233", "callee": "101",
            "date": str(int(time.time()))}
    return client_for().post(URL, {**base, **fields})


def test_webhook_rejects_wrong_token(client_for, lead):
    r = client_for().post("/api/telephony/onlinepbx/wrong/", {"uuid": "x", "direction": "inbound"})
    assert r.status_code == 403
    assert not Call.objects.exists()


def test_webhook_disabled_without_token(client_for, settings, lead):
    settings.ONLINEPBX_WEBHOOK_TOKEN = ""
    assert client_for().post("/api/telephony/onlinepbx//", {}).status_code == 404
    assert client_for().post(URL, {"uuid": "x", "direction": "inbound"}).status_code == 403


def test_answered_inbound_call_lands_on_lead_card(client_for, lead, agent):
    assert hook(client_for, event="call_start").status_code == 200
    call = Call.objects.get()
    assert call.status == CallStatus.RINGING and call.lead == lead and call.user == agent
    # kiruvchi qo'ng'iroqda karta ochilishi uchun xabar
    assert Notification.objects.filter(user=agent, kind=NotificationKind.INCOMING_CALL, lead=lead).exists()

    hook(client_for, event="call_answered")
    hook(client_for, event="call_end", call_duration="95", dialog_duration="80",
         download_url="https://records.onpbx.ru/u-1.mp3")
    call.refresh_from_db()
    assert call.status == CallStatus.ANSWERED and call.talk_seconds == 80 and call.duration == 95
    assert call.recording_url.endswith("u-1.mp3")
    ev = LeadEvent.objects.get(lead=lead, kind=EventKind.CALL)
    assert ev.actor == agent and ev.data["talk_seconds"] == 80 and ev.data["has_recording"] is True
    lead.refresh_from_db()
    assert lead.last_activity_at is not None
    assert not Task.objects.filter(lead=lead).exists()  # gaplashilgan — qayta qo'ng'iroq vazifasi yo'q


def test_repeated_end_event_is_idempotent(client_for, lead):
    for _ in range(3):
        hook(client_for, event="call_end", call_duration="30", dialog_duration="20")
    assert Call.objects.count() == 1
    assert LeadEvent.objects.filter(lead=lead, kind=EventKind.CALL).count() == 1


def test_missed_inbound_creates_single_callback_task(client_for, lead, agent):
    hook(client_for, event="call_end", call_duration="25", dialog_duration="0")
    hook(client_for, uuid="u-2", event="call_end", call_duration="10", dialog_duration="0")
    assert Call.objects.filter(status=CallStatus.MISSED).count() == 2
    tasks = Task.objects.filter(lead=lead, completed_at__isnull=True)
    assert tasks.count() == 1  # mijoz ikki marta qo'ng'iroq qildi — vazifa bitta
    task = tasks.get()
    assert task.responsible == agent and task.task_type.name == "Qo'ng'iroq"
    assert task.due_at >= timezone.now()
    assert Notification.objects.filter(user=agent, kind=NotificationKind.MISSED_CALL).count() == 1  # dedupe
    lead.refresh_from_db()
    assert lead.last_activity_at is None  # javobsiz qo'ng'iroq lidni 'ishlangan' qilmaydi


def test_missed_call_at_night_is_due_next_morning(lead):
    from apps.automation.services import next_work_moment

    night = timezone.make_aware(datetime(2026, 12, 7, 23, 0))  # dushanba 23:00
    morning = next_work_moment(night)
    assert timezone.localtime(morning).hour == 9 and timezone.localtime(morning).day == 8
    sunday_evening = timezone.make_aware(datetime(2026, 12, 13, 20, 0))  # yakshanba dam olish
    assert timezone.localtime(next_work_moment(sunday_evening)).day == 14


def test_unknown_inbound_number_creates_lead(client_for, funnel, agent):
    hook(client_for, caller="+998 93 555 66 77", event="call_start")
    lead = Lead.objects.get(contact__phones__phone="+998935556677")
    assert lead.source.name == "Kiruvchi qo'ng'iroq"
    assert Call.objects.get().lead == lead


def test_unknown_inbound_assigned_in_work_hours(client_for, funnel, work_hours, make_user):
    op = make_user(role=Role.OPERATOR)
    hook(client_for, caller="998935556677", callee="200", event="call_start")
    lead = Lead.objects.get()
    assert lead.responsible == op
    assert Notification.objects.filter(user=op, kind=NotificationKind.INCOMING_CALL).exists()


def test_outbound_call_marks_lead_worked_even_unanswered(client_for, lead, agent):
    hook(client_for, uuid="o-1", direction="outbound", caller="101", callee="+998901112233",
         event="call_end", call_duration="20", dialog_duration="0")
    call = Call.objects.get()
    assert call.user == agent and call.lead == lead and call.status == CallStatus.MISSED
    assert not Task.objects.filter(lead=lead).exists()  # chiquvchida avtomatik vazifa yo'q
    lead.refresh_from_db()
    assert lead.last_activity_at is not None


def test_outbound_to_unknown_number_does_not_create_lead(client_for, funnel, agent):
    hook(client_for, uuid="o-2", direction="outbound", caller="101", callee="998977777777",
         event="call_end", call_duration="20", dialog_duration="10")
    assert not Lead.objects.exists()
    assert Call.objects.get().lead is None


def test_internal_calls_ignored(client_for, lead):
    hook(client_for, direction="local", caller="101", callee="102", event="call_end", call_duration="5")
    assert not Call.objects.exists()


def test_non_https_recording_is_not_stored(client_for, lead):
    hook(client_for, event="call_end", call_duration="30", dialog_duration="20",
         download_url="javascript:alert(1)")
    assert Call.objects.get().recording_url == ""


def test_call_visibility_and_recording(client_for, lead, agent, make_user, rop):
    hook(client_for, event="call_end", call_duration="30", dialog_duration="20",
         download_url="https://records.onpbx.ru/u-1.mp3")
    other = make_user(role=Role.OPERATOR)
    call = Call.objects.get()

    r = client_for(agent).get(f"/api/telephony/calls/?lead={lead.id}")
    assert r.status_code == 200 and r.data["count"] == 1
    assert "recording_url" not in r.data["results"][0] and r.data["results"][0]["has_recording"] is True
    assert client_for(agent).get(f"/api/telephony/calls/{call.id}/recording/").data["url"].endswith(".mp3")

    assert client_for(other).get("/api/telephony/calls/").data["count"] == 0
    assert client_for(other).get(f"/api/telephony/calls/{call.id}/recording/").status_code == 404
    assert client_for(rop).get("/api/telephony/calls/").data["count"] == 1


def test_originate_calls_pbx_with_extension(client_for, lead, agent, monkeypatch):
    sent = []

    def fake_api(path, data, headers=None):
        sent.append((path, data, headers))
        if path == "auth.json":
            return {"status": "1", "data": {"key_id": "kid", "key": "k"}}
        return {"status": "1", "data": {}}

    monkeypatch.setattr(pbx, "api_call", fake_api)
    r = client_for(agent).post("/api/telephony/calls/originate/", {"lead": lead.id}, format="json")
    assert r.status_code == 200, r.data
    assert r.data == {"phone": "+998901112233", "extension": "101"}
    path, data, headers = sent[-1]
    assert path == "call/now.json" and data == {"from": "101", "to": "998901112233"}
    assert headers == {"x-pbx-authentication": "kid:k"}


def test_originate_reauths_when_key_expired(client_for, lead, agent, monkeypatch):
    calls = {"auth": 0, "now": 0}

    def fake_api(path, data, headers=None):
        if path == "auth.json":
            calls["auth"] += 1
            return {"status": "1", "data": {"key_id": "kid", "key": f"k{calls['auth']}"}}
        calls["now"] += 1
        return {"status": "0", "isNotAuth": True} if calls["now"] == 1 else {"status": "1"}

    monkeypatch.setattr(pbx, "api_call", fake_api)
    r = client_for(agent).post("/api/telephony/calls/originate/", {"lead": lead.id}, format="json")
    assert r.status_code == 200 and calls == {"auth": 2, "now": 2}


def test_originate_rules(client_for, lead, agent, make_user, monkeypatch):
    no_ext = make_user(role=Role.OPERATOR)
    assert client_for(no_ext).post("/api/telephony/calls/originate/", {"lead": lead.id},
                                   format="json").status_code == 400
    other = make_user(role=Role.OPERATOR, pbx_extension="102")
    assert client_for(other).post("/api/telephony/calls/originate/", {"lead": lead.id},
                                  format="json").status_code == 403
    r = client_for(agent).post("/api/telephony/calls/originate/", {"lead": lead.id, "phone": "+998977777777"},
                               format="json")
    assert r.status_code == 400 and "phone" in r.data  # begona raqamga kartadan qo'ng'iroq qilinmaydi

    def down(*a, **k):
        raise pbx.PbxError("timeout")

    monkeypatch.setattr(pbx, "api_call", down)
    r = client_for(agent).post("/api/telephony/calls/originate/", {"lead": lead.id}, format="json")
    assert r.status_code == 400 and "timeout" in str(r.data)


def test_pbx_extension_must_be_unique_and_digits(client_for, rop, agent):
    r = client_for(rop).patch(f"/api/users/{agent.id}/", {"pbx_extension": "10a"}, format="json")
    assert r.status_code == 400
    other = client_for(rop).post("/api/users/", {"username": "x2", "password": "Parol-12345!", "role": "operator",
                                                 "pbx_extension": "101"}, format="json")
    assert other.status_code == 400
    ok = client_for(rop).post("/api/users/", {"username": "x3", "password": "Parol-12345!", "role": "operator"},
                              format="json")
    assert ok.status_code == 201  # bo'sh ichki raqam ko'p xodimda bo'lishi mumkin


def test_live_calls_show_ringing_call_to_its_agent(client_for, lead, agent, make_user, rop):
    other = make_user(role=Role.OPERATOR, pbx_extension="102")
    hook(client_for, event="call_start")
    live = client_for(agent).get("/api/telephony/calls/live/").data
    assert len(live) == 1
    assert live[0]["lead"] == lead.id and live[0]["lead_name"] == "Aziz" and live[0]["stage"] == "Yangi"
    assert live[0]["status"] == CallStatus.RINGING
    assert client_for(other).get("/api/telephony/calls/live/").data == []
    assert client_for(rop).get("/api/telephony/calls/live/").data == []  # ROP'ga hamma qo'ng'iroq oynasi chiqmaydi

    hook(client_for, event="call_answered")
    assert client_for(agent).get("/api/telephony/calls/live/").data[0]["status"] == CallStatus.IN_PROGRESS
    hook(client_for, event="call_end", call_duration="30", dialog_duration="20")
    assert client_for(agent).get("/api/telephony/calls/live/").data == []


def test_live_call_without_extension_goes_to_responsible(client_for, lead, agent):
    hook(client_for, event="call_start", callee="")  # guruh raqamiga kelgan, xodim hali noma'lum
    assert Call.objects.get().user is None
    assert len(client_for(agent).get("/api/telephony/calls/live/").data) == 1


def test_stale_live_call_hidden(client_for, lead, agent):
    hook(client_for, event="call_start")
    Call.objects.update(started_at=timezone.now() - timedelta(minutes=11))
    assert client_for(agent).get("/api/telephony/calls/live/").data == []


def test_answered_outbound_call_closes_call_task(client_for, lead, agent):
    call_type = TaskType.objects.get(name="Qo'ng'iroq")
    task = Task.objects.create(lead=lead, task_type=call_type, responsible=agent, due_at=timezone.now())
    # 8 soniyalik suhbat — vazifa ochiq qoladi
    hook(client_for, uuid="o-2", direction="outbound", caller="101", callee="+998901112233",
         event="call_end", call_duration="20", dialog_duration="8")
    task.refresh_from_db()
    assert task.completed_at is None
    hook(client_for, uuid="o-3", direction="outbound", caller="101", callee="+998901112233",
         event="call_end", call_duration="60", dialog_duration="45")
    task.refresh_from_db()
    assert task.completed_at is not None and task.completed_by == agent
    assert "45 s" in task.result
    assert LeadEvent.objects.filter(lead=lead, kind=EventKind.TASK_COMPLETED, data__auto=True).exists()
