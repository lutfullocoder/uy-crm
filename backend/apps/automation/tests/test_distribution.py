import threading
from collections import Counter
from datetime import datetime, time, timedelta

import pytest
from django.db import connection
from django.utils import timezone

from apps.accounts.models import Role
from apps.activity.models import Task
from apps.automation import services
from apps.automation.models import Notification, NotificationKind
from apps.configurator.models import CompanySettings
from apps.crm.models import EventKind, Lead, LeadEvent

pytestmark = pytest.mark.django_db


def test_round_robin_spreads_leads_evenly(work_hours, operators, intake):
    leads = [intake() for _ in range(9)]
    counts = Counter(Lead.objects.filter(pk__in=[x.pk for x in leads]).values_list("responsible", flat=True))
    assert set(counts) == {o.id for o in operators}
    assert set(counts.values()) == {3}


def test_assignment_creates_call_task_and_notification(work_hours, operators, intake):
    before = timezone.now()
    lead = intake(name="Aziz")
    lead.refresh_from_db()
    op = lead.responsible
    task = Task.objects.get(lead=lead)
    assert task.responsible == op and task.task_type.name == "Qo'ng'iroq"
    assert timedelta(minutes=4) < task.due_at - before < timedelta(minutes=6)  # 5 daqiqada qo'ng'iroq
    n = Notification.objects.get(user=op)
    assert n.kind == NotificationKind.NEW_LEAD and "Aziz" in n.title
    assert LeadEvent.objects.filter(lead=lead, kind=EventKind.RESPONSIBLE_CHANGED, data__auto=True).exists()


def test_load_balancing_prefers_free_operator(work_hours, operators, intake, funnel):
    """Ishlanmagan (1-etapdagi) lidi kam operator oldin oladi."""
    a, b, c = operators
    for _ in range(3):
        intake(responsible=a)
    intake(responsible=b)
    lead = intake()
    lead.refresh_from_db()
    assert lead.responsible == c
    # a ning lidlari keyingi etapga o'tsa, u yana bo'sh hisoblanadi
    Lead.objects.filter(responsible=a).update(stage=funnel["contact"])
    lead2 = intake()
    lead2.refresh_from_db()
    assert lead2.responsible == a


def test_operator_on_leave_skipped(work_hours, operators, intake):
    a, b, c = operators
    a.accepts_leads = False
    a.save()
    c.is_active = False
    c.save()
    for _ in range(4):
        assert intake().responsible == b


def test_after_hours_lead_waits_for_morning(operators, intake, monkeypatch):
    lead = intake()  # sukut: ish vaqti emas
    assert lead.responsible is None and not Task.objects.exists()
    assert services.distribute_waiting() == 0
    monkeypatch.setattr(services, "is_work_time", lambda now=None: True)
    assert services.distribute_waiting() == 1
    lead.refresh_from_db()
    assert lead.responsible in operators


def test_no_operator_alerts_rop_once(work_hours, rop, intake):
    intake()
    services.distribute_waiting()
    services.distribute_waiting()
    assert Notification.objects.filter(user=rop, kind=NotificationKind.UNASSIGNED_LEADS).count() == 1


def test_manual_and_office_leads_not_distributed(work_hours, operators, office, intake, client_for):
    own = operators[0]
    res = client_for(own).post("/api/leads/", {"phone": "+998901112233"}, format="json")
    assert res.data["responsible"]["id"] == own.id
    lead = intake(office_manager=office)
    assert lead.responsible is None


def test_returned_lead_notifies_responsible(work_hours, operators, intake):
    lead = intake(phone="+998901234567")
    lead.refresh_from_db()
    intake(phone="+998901234567")
    assert Notification.objects.filter(user=lead.responsible, kind=NotificationKind.LEAD_RETURNED).count() == 1


def test_returned_lead_of_fired_operator_redistributed(work_hours, operators, intake):
    lead = intake(phone="+998901234567")
    lead.refresh_from_db()
    old = lead.responsible
    old.is_active = False
    old.save()
    intake(phone="+998901234567")
    lead.refresh_from_db()
    assert lead.responsible not in (None, old)


@pytest.mark.django_db(transaction=True)
def test_parallel_intake_balanced(work_hours, funnel, make_user):
    ops = [make_user(role=Role.OPERATOR) for _ in range(2)]
    from apps.crm.services import intake_lead

    errors = []

    def worker(i):
        try:
            intake_lead(phone=f"+9989000000{i:02d}")
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)
        finally:
            connection.close()

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(10)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert errors == []
    counts = Counter(Lead.objects.values_list("responsible", flat=True))
    assert counts == {ops[0].id: 5, ops[1].id: 5}


def test_is_work_time_uses_settings(db, monkeypatch):
    monkeypatch.undo()  # haqiqiy funksiya
    from apps.automation import services as real

    s = CompanySettings.get()
    s.work_start, s.work_end, s.work_days = time(9), time(18), [0, 1, 2, 3, 4]
    s.save()
    tz = timezone.get_current_timezone()
    monday_10 = datetime(2026, 12, 7, 10, 0, tzinfo=tz)
    assert real.is_work_time(monday_10)
    assert not real.is_work_time(monday_10.replace(hour=8, minute=59))
    assert not real.is_work_time(monday_10.replace(hour=18))
    assert not real.is_work_time(monday_10 + timedelta(days=5))  # shanba


def test_distribution_endpoint_rop_only(work_hours, rop, operators, intake, client_for, monkeypatch):
    monkeypatch.setattr(services, "is_work_time", lambda now=None: False)
    intake()
    intake()
    assert client_for(operators[0]).get("/api/distribution/").status_code == 403
    data = client_for(rop).get("/api/distribution/").data
    assert data["unassigned"] == 2 and data["work_time"] is False and len(data["operators"]) == 3
    res = client_for(rop).post("/api/distribution/")  # ROP qo'lda — ish vaqtidan tashqarida ham
    assert res.data == {"assigned": 2, "unassigned": 0}
