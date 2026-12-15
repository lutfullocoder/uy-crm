import re
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import Role
from apps.activity.models import Task
from apps.activity.services import update_task
from apps.automation import services, telegram
from apps.automation.models import Notification, NotificationKind
from apps.crm.models import Lead

pytestmark = pytest.mark.django_db


@pytest.fixture
def lead(intake, operator):
    return intake(responsible=operator, name="Malika")


def make_task(lead, user, minutes):
    return Task.objects.create(lead=lead, responsible=user, due_at=timezone.now() + timedelta(minutes=minutes),
                               text="Qayta qo'ng'iroq")


def kinds(user):
    return list(Notification.objects.filter(user=user).values_list("kind", flat=True))


def test_task_reminder_once(lead, operator):
    make_task(lead, operator, 10)
    make_task(lead, operator, 120)  # hali erta
    assert services.remind_due_tasks() == 1
    assert services.remind_due_tasks() == 0
    assert kinds(operator) == [NotificationKind.TASK_REMINDER]


def test_overdue_30_min_alerts_rop(lead, operator, rop):
    make_task(lead, operator, -20)
    assert services.escalate_overdue_tasks() == 0
    t = make_task(lead, operator, -31)
    assert services.escalate_overdue_tasks() == 1
    assert services.escalate_overdue_tasks() == 0
    n = Notification.objects.get(user=rop)
    assert n.kind == NotificationKind.TASK_OVERDUE and str(operator) in n.title and n.lead_id == lead.id
    assert NotificationKind.TASK_OVERDUE in kinds(operator)
    t.completed_at = timezone.now()
    t.save()


def test_completed_task_not_escalated(lead, operator, rop):
    t = make_task(lead, operator, -40)
    t.completed_at = timezone.now()
    t.save()
    assert services.escalate_overdue_tasks() == 0


def test_moving_due_date_resets_reminder(lead, operator):
    t = make_task(lead, operator, 5)
    services.remind_due_tasks()
    update_task(t, operator, {"due_at": timezone.now() + timedelta(minutes=10)})
    assert services.remind_due_tasks() == 1


def test_meeting_reminder(lead, operator, make_user):
    from apps.meetings.models import Meeting

    om = make_user(role=Role.OFFICE_MANAGER)
    start = timezone.now() + timedelta(minutes=40)
    Meeting.objects.create(lead=lead, office_manager=om, starts_at=start, ends_at=start + timedelta(hours=1))
    assert services.remind_meetings() == 1 and services.remind_meetings() == 0
    assert kinds(om) == [NotificationKind.MEETING_REMINDER]
    assert NotificationKind.MEETING_REMINDER in kinds(operator)


def test_stale_leads_daily_summary(intake, rop):
    old = intake()
    Lead.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=30), last_activity_at=None)
    intake()
    assert services.report_stale_leads() == 1
    services.report_stale_leads()
    assert Notification.objects.filter(user=rop, kind=NotificationKind.STALE_LEADS).count() == 1


def test_cancel_request_notifies_rop(rop, office, intake):
    from decimal import Decimal

    from apps.realty import services as realty
    from apps.realty.models import Apartment, Building, Project

    b = Building.objects.create(project=Project.objects.create(name="P"), name="A")
    apt = Apartment.objects.create(building=b, floor=1, number="1", rooms=1, area=40, price_per_m2=1,
                                   total_price=40)
    lead = intake(office_manager=office)
    booking = realty.create_booking(apt, lead, office, amount=Decimal(1))
    realty.request_cancel(booking, office, reason="Fikridan qaytdi", refund_amount=None)
    n = Notification.objects.get(user=rop)
    assert n.kind == NotificationKind.CANCEL_REQUESTED and "Fikridan qaytdi" in n.text


# ---------- API ----------

def test_notifications_api_own_only(client_for, lead, operator, make_user):
    other = make_user(role=Role.OPERATOR)
    services.notify(operator, NotificationKind.NEW_LEAD, "Birinchi")
    services.notify(operator, NotificationKind.NEW_LEAD, "Ikkinchi")
    services.notify(other, NotificationKind.NEW_LEAD, "Boshqaniki")
    c = client_for(operator)
    assert c.get("/api/notifications/unread-count/").data == {"unread": 2}
    items = c.get("/api/notifications/").data["results"]
    assert [i["title"] for i in items] == ["Ikkinchi", "Birinchi"]
    c.post(f"/api/notifications/{items[0]['id']}/read/")
    assert c.get("/api/notifications/?unread=1").data["count"] == 1
    other_id = Notification.objects.get(user=other).id
    assert c.post(f"/api/notifications/{other_id}/read/").status_code == 404
    c.post("/api/notifications/read-all/")
    assert c.get("/api/notifications/unread-count/").data == {"unread": 0}


# ---------- Telegram ----------

def test_telegram_sent_after_commit(operator, settings, monkeypatch, django_capture_on_commit_callbacks):
    settings.TELEGRAM_BOT_TOKEN = "test-token"
    sent = []
    monkeypatch.setattr(telegram, "api_call", lambda method, payload, timeout=10: sent.append(payload) or {"ok": 1})
    operator.telegram_chat_id = "555"
    operator.save()
    with django_capture_on_commit_callbacks(execute=True):
        n = services.notify(operator, NotificationKind.DAILY_REPORT, "Kunlik hisobot", "Lidlar: 5")
    assert sent == [{"chat_id": "555", "text": "Kunlik hisobot\nLidlar: 5",
                     "disable_web_page_preview": True}]
    n.refresh_from_db()
    assert n.telegram_sent_at is not None


@pytest.mark.parametrize("kind", [k for k in NotificationKind if k != NotificationKind.DAILY_REPORT])
def test_only_daily_report_goes_to_telegram(kind, operator, settings, django_capture_on_commit_callbacks):
    """Boshqa xabarlar faqat tizim ichida: Telegram ulangan bo'lsa ham botga ketmaydi."""
    settings.TELEGRAM_BOT_TOKEN = "test-token"
    operator.telegram_chat_id = "555"
    operator.save()
    with django_capture_on_commit_callbacks() as callbacks:
        n = services.notify(operator, kind, "x")
    assert n is not None and callbacks == []


def test_telegram_error_recorded(operator, settings, monkeypatch):
    from apps.automation.tasks import send_telegram

    settings.TELEGRAM_BOT_TOKEN = "test-token"

    def fail(*a, **k):
        raise telegram.TelegramError("chat not found")

    monkeypatch.setattr(telegram, "api_call", fail)
    operator.telegram_chat_id = "555"
    operator.save()
    n = Notification.objects.create(user=operator, kind=NotificationKind.NEW_LEAD, title="x")
    with pytest.raises(Exception):  # noqa: B017 — eager rejimda qayta urinish istisnosi
        send_telegram.apply(args=[n.id], throw=True)
    n.refresh_from_db()
    assert n.telegram_sent_at is None and "chat not found" in n.telegram_error


def test_no_telegram_without_chat(operator, settings, django_capture_on_commit_callbacks):
    settings.TELEGRAM_BOT_TOKEN = "test-token"
    with django_capture_on_commit_callbacks() as callbacks:
        services.notify(operator, NotificationKind.DAILY_REPORT, "x")
    assert callbacks == []


def test_telegram_link_flow(client_for, operator, settings, monkeypatch):
    settings.TELEGRAM_BOT_USERNAME = "uycrm_bot"
    settings.TELEGRAM_WEBHOOK_SECRET = "hook-secret"
    url = client_for(operator).get("/api/notifications/telegram-link/").data["url"]
    assert url.startswith("https://t.me/uycrm_bot?start=")
    code = url.split("start=")[1]
    assert re.fullmatch(r"[A-Za-z0-9_-]{1,64}", code)  # Telegram start parametri talabi
    update = {"message": {"chat": {"id": 777, "type": "private"}, "text": f"/start {code}"}}
    hook = "/api/integrations/telegram/webhook/"
    assert client_for().post(hook, update, format="json").status_code == 403  # sirsiz
    res = client_for().post(hook, update, format="json", HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN="hook-secret")
    assert res.status_code == 200
    operator.refresh_from_db()
    assert operator.telegram_chat_id == "777"
    # soxta kod ulamaydi
    bad = {"message": {"chat": {"id": 888, "type": "private"}, "text": "/start abc"}}
    client_for().post(hook, bad, format="json", HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN="hook-secret")
    assert not type(operator).objects.filter(telegram_chat_id="888").exists()
    # uzish
    assert client_for(operator).delete("/api/notifications/telegram-link/").data["connected"] is False


def test_user_cannot_set_chat_id_directly(client_for, rop, operator):
    res = client_for(rop).patch(f"/api/users/{operator.id}/", {"telegram_chat_id": "1", "accepts_leads": False},
                                format="json")
    assert res.status_code == 200
    operator.refresh_from_db()
    assert operator.telegram_chat_id == "" and operator.accepts_leads is False


def test_telegram_long_text_split():
    text = "\n".join(f"qator {i} " + "x" * 90 for i in range(100))
    parts = telegram.split_text(text)
    assert len(parts) > 1 and all(len(p) <= 4000 for p in parts)
    assert "\n".join(parts) == text
    assert telegram.split_text("y" * 9000) == ["y" * 4000, "y" * 4000, "y" * 1000]


def test_telegram_report_button(client_for, rop, operator, settings, monkeypatch):
    from apps.integrations.services import REPORT_BUTTON

    settings.TELEGRAM_BOT_TOKEN = "t"
    settings.TELEGRAM_WEBHOOK_SECRET = "hook-secret"
    sent = []
    monkeypatch.setattr(telegram, "api_call", lambda method, payload, timeout=10: sent.append(payload) or {"ok": 1})
    hook = "/api/integrations/telegram/webhook/"

    def press(chat_id, text=REPORT_BUTTON):
        sent.clear()
        update = {"message": {"chat": {"id": chat_id, "type": "private"}, "text": text}}
        assert client_for().post(hook, update, format="json",
                                 HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN="hook-secret").status_code == 200
        return sent[-1]

    # ROP botga ulanadi — tugma chiqadi
    settings.TELEGRAM_BOT_USERNAME = "uycrm_bot"
    code = client_for(rop).get("/api/notifications/telegram-link/").data["url"].split("start=")[1]
    msg = press(100, f"/start {code}")
    assert msg["reply_markup"]["keyboard"][0][0]["text"] == REPORT_BUTTON

    # tugma bosilganda bugungi hisobot keladi
    msg = press(100)
    assert msg["text"].startswith("Kunlik hisobot") and str(operator) in msg["text"]
    assert press(100, "/hisobot")["text"].startswith("Kunlik hisobot")
    # kodsiz /start ham tugmani qaytaradi
    assert "reply_markup" in press(100, "/start")

    # operator hisobot ololmaydi, ulanmagan odam ham
    operator.telegram_chat_id = "200"
    operator.save(update_fields=["telegram_chat_id"])
    assert press(200)["text"] == "Hisobot faqat rahbar (ROP) uchun."
    assert press(300)["text"].startswith("Bot hali CRM hisobingizga ulanmagan")
    assert "Telegram'ga ulash" in press(301, "/start")["text"]  # havolasiz Start — yo'l-yo'riq


def test_telegram_link_code_expires_and_rejects_tampering(operator, monkeypatch):
    code = telegram.make_link_code(operator)
    assert telegram.read_link_code(code) == operator.pk
    pk, ts, sig = code.split("_")
    assert telegram.read_link_code(f"{pk}_{ts}_{'0' * len(sig)}") is None  # soxta imzo
    assert telegram.read_link_code("1_2") is None and telegram.read_link_code("x_y_z") is None
    real = telegram.time.time()
    monkeypatch.setattr(telegram.time, "time", lambda: real + telegram.LINK_MAX_AGE + 5)
    assert telegram.read_link_code(code) is None  # 24 soatdan keyin eskiradi
