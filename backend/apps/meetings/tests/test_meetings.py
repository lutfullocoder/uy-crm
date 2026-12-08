import threading
from datetime import time, timedelta

import pytest
from django.db import connection
from django.utils import timezone

from apps.accounts.models import Role
from apps.activity.models import Task
from apps.crm.models import EventKind, Lead, LeadEvent
from apps.meetings.models import DayOff, Meeting, MeetingStatus, WorkSchedule
from apps.meetings.services import NO_SHOW_TASK_TEXT, SlotTaken, schedule_meeting

pytestmark = pytest.mark.django_db


def book(client, lead_id, office_id, starts_at, **extra):
    return client.post("/api/meetings/", {"lead": lead_id, "office_manager": office_id,
                                          "starts_at": starts_at.isoformat(), **extra}, format="json")


# ---------- ish jadvali ----------

def test_only_rop_edits_schedule(funnel, rop, operator, office, client_for):
    payload = {"office_manager": office.id, "weekday": 0, "start_time": "09:00", "end_time": "18:00",
               "slot_minutes": 45}
    assert client_for(operator).post("/api/work-schedules/", payload, format="json").status_code == 403
    assert client_for(rop).post("/api/work-schedules/", payload, format="json").status_code == 201
    assert len(client_for(operator).get("/api/work-schedules/").data) == 1


@pytest.mark.parametrize("payload,field", [
    ({"start_time": "18:00", "end_time": "09:00"}, "end_time"),
    ({"slot_minutes": 5}, "slot_minutes"),
])
def test_schedule_validation(funnel, rop, office, client_for, payload, field):
    base = {"office_manager": office.id, "weekday": 0, "start_time": "09:00", "end_time": "18:00"}
    res = client_for(rop).post("/api/work-schedules/", {**base, **payload}, format="json")
    assert res.status_code == 400 and field in res.data


def test_schedule_overlap_and_role(funnel, rop, office, operator, client_for):
    c = client_for(rop)
    base = {"office_manager": office.id, "weekday": 0, "start_time": "09:00", "end_time": "13:00"}
    assert c.post("/api/work-schedules/", base, format="json").status_code == 201
    dup = c.post("/api/work-schedules/", {**base, "start_time": "12:00", "end_time": "15:00"}, format="json")
    assert dup.status_code == 400
    lunch_after = c.post("/api/work-schedules/", {**base, "start_time": "14:00", "end_time": "18:00"},
                         format="json")
    assert lunch_after.status_code == 201
    assert c.post("/api/work-schedules/", {**base, "office_manager": operator.id},
                  format="json").status_code == 400


# ---------- bo'sh soatlar ----------

def test_slots_exclude_busy_and_day_off(funnel, schedule, operator, new_lead, client_for, slot):
    c = client_for(operator)
    day = slot(1).date().isoformat()
    slots = c.get(f"/api/meetings/slots/?date={day}").data[0]["slots"]
    assert len(slots) == 4 and all(s["is_free"] for s in slots)

    lead = new_lead(operator)
    assert book(c, lead["id"], schedule.id, slot(1, 10)).status_code == 201
    slots = c.get(f"/api/meetings/slots/?date={day}&office_manager={schedule.id}").data[0]["slots"]
    assert [s["is_free"] for s in slots] == [True, False, True, True]

    DayOff.objects.create(office_manager=schedule, date=slot(2).date())
    week = c.get(f"/api/meetings/slots/?date={day}&days=3").data
    assert [len(d["slots"]) for d in week] == [4, 0, 4]


def test_slots_skip_past_times(funnel, schedule, operator, client_for):
    today = timezone.localdate().isoformat()
    for s in client_for(operator).get(f"/api/meetings/slots/?date={today}").data[0]["slots"]:
        assert s["starts_at"] >= timezone.now().isoformat()[:16] or not s["is_free"]


# ---------- belgilash ----------

def test_operator_books_free_slot(funnel, schedule, operator, new_lead, client_for, slot):
    lead = new_lead(operator)
    res = book(client_for(operator), lead["id"], schedule.id, slot(1, 11), summary="2 xona, 60 m²")
    assert res.status_code == 201, res.data
    from django.utils.dateparse import parse_datetime
    assert parse_datetime(res.data["ends_at"]) == slot(1, 12)
    assert res.data["lead"]["phone"] == "+998901234567"
    assert res.data["lead"]["operator"]["id"] == operator.id
    assert Lead.objects.get(id=lead["id"]).office_manager == schedule
    assert client_for(schedule).get(f"/api/leads/{lead['id']}/").status_code == 200
    assert LeadEvent.objects.filter(lead_id=lead["id"], kind=EventKind.MEETING_SCHEDULED).exists()


def test_operator_cannot_book_outside_schedule(funnel, schedule, operator, new_lead, client_for, slot):
    lead = new_lead(operator)
    c = client_for(operator)
    assert book(c, lead["id"], schedule.id, slot(1, 15)).status_code == 400          # ish vaqtidan tashqari
    assert book(c, lead["id"], schedule.id, slot(1, 10, 30)).status_code == 400      # slot boshi emas
    res = book(c, lead["id"], schedule.id, slot(1, 15), outside_schedule=True, ends_at=slot(1, 16).isoformat())
    assert res.status_code == 403


def test_same_slot_twice_is_conflict(funnel, schedule, make_user, new_lead, client_for, slot):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    la, lb = new_lead(a, phone="+998901111111"), new_lead(b, phone="+998902222222")
    assert book(client_for(a), la["id"], schedule.id, slot(1, 10)).status_code == 201
    res = book(client_for(b), lb["id"], schedule.id, slot(1, 10))
    assert res.status_code == 409


def test_office_manager_can_book_walk_in_outside_schedule(funnel, schedule, client_for, slot):
    c = client_for(schedule)
    lead = c.post("/api/leads/", {"phone": "+998901234567", "source": funnel["refs"]["walkin"].id},
                  format="json").data
    res = book(c, lead["id"], schedule.id, slot(1, 17), outside_schedule=True, ends_at=slot(1, 18).isoformat())
    assert res.status_code == 201
    overlap = book(c, lead["id"], schedule.id, slot(1, 17, 30), outside_schedule=True,
                   ends_at=slot(1, 18, 30).isoformat())
    assert overlap.status_code == 409


def test_inactive_or_wrong_role_manager(funnel, schedule, operator, new_lead, client_for, slot):
    lead = new_lead(operator)
    assert book(client_for(operator), lead["id"], operator.id, slot(1, 10)).status_code == 400
    schedule.is_active = False
    schedule.save()
    assert book(client_for(operator), lead["id"], schedule.id, slot(1, 10)).status_code == 400


def test_cannot_book_foreign_or_closed_lead(funnel, schedule, make_user, rop, new_lead, client_for, slot):
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    lead = new_lead(a)
    assert book(client_for(b), lead["id"], schedule.id, slot(1, 10)).status_code == 404
    client_for(rop).post(f"/api/leads/{lead['id']}/move/", {"stage": funnel["stages"]["won"].id}, format="json")
    assert book(client_for(a), lead["id"], schedule.id, slot(1, 10)).status_code == 400


@pytest.mark.django_db(transaction=True)
def test_parallel_booking_same_slot_only_one_wins(funnel, schedule, slot):
    """Baza qulfi: ikki operator bir soniyada bir slotni bossa, faqat bittasi yoziladi."""
    from apps.crm.services import intake_lead

    leads = [intake_lead(phone=f"+99890000000{i}")[0] for i in range(4)]
    ok, taken, other = [], [], []

    def worker(lead):
        try:
            schedule_meeting(lead, schedule, office_manager=schedule, starts_at=slot(1, 9))
            ok.append(lead.id)
        except SlotTaken:
            taken.append(lead.id)
        except Exception as exc:  # noqa: BLE001
            other.append(exc)
        finally:
            connection.close()

    threads = [threading.Thread(target=worker, args=(lead,)) for lead in leads]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert other == []
    assert len(ok) == 1 and len(taken) == 3
    assert Meeting.objects.filter(status=MeetingStatus.SCHEDULED).count() == 1


# ---------- kalendar ----------

def test_calendar_visibility(funnel, schedule, make_user, rop, new_lead, client_for, slot):
    om2 = make_user(role=Role.OFFICE_MANAGER)
    for wd in range(7):
        WorkSchedule.objects.create(office_manager=om2, weekday=wd, start_time=time(9), end_time=time(13))
    a, b = make_user(role=Role.OPERATOR), make_user(role=Role.OPERATOR)
    book(client_for(a), new_lead(a, phone="+998901111111")["id"], schedule.id, slot(1, 9))
    book(client_for(b), new_lead(b, phone="+998902222222")["id"], om2.id, slot(1, 9))
    day = slot(1).date().isoformat()
    assert len(client_for(schedule).get(f"/api/meetings/?date={day}").data) == 1
    assert len(client_for(a).get(f"/api/meetings/?date={day}").data) == 1
    assert len(client_for(rop).get(f"/api/meetings/?date={day}").data) == 2
    assert len(client_for(rop).get(f"/api/meetings/?date={day}&office_manager={om2.id}").data) == 1
    assert client_for(schedule).get("/api/meetings/").data == []  # sukut: bugun


# ---------- Keldi / Kelmadi / Ko'chirish / Bekor ----------

def _booked(client_for, operator, schedule, new_lead, starts_at):
    lead = new_lead(operator)
    res = book(client_for(operator), lead["id"], schedule.id, starts_at)
    assert res.status_code == 201, res.data
    return lead, res.data


def test_arrived_only_by_office_manager(funnel, schedule, operator, new_lead, client_for, slot):
    lead, m = _booked(client_for, operator, schedule, new_lead, slot(1, 9))
    Meeting.objects.filter(id=m["id"]).update(starts_at=timezone.now() - timedelta(minutes=5),
                                              ends_at=timezone.now() + timedelta(minutes=55))
    assert client_for(operator).post(f"/api/meetings/{m['id']}/arrived/").status_code == 403
    res = client_for(schedule).post(f"/api/meetings/{m['id']}/arrived/")
    assert res.status_code == 200 and res.data["status"] == "arrived"
    assert client_for(schedule).post(f"/api/meetings/{m['id']}/arrived/").status_code == 400


def test_arrived_too_early_rejected(funnel, schedule, operator, new_lead, client_for, slot):
    _, m = _booked(client_for, operator, schedule, new_lead, slot(2, 9))
    assert client_for(schedule).post(f"/api/meetings/{m['id']}/arrived/").status_code == 400


def test_no_show_returns_to_operator_with_task(funnel, schedule, operator, new_lead, client_for, slot):
    lead, m = _booked(client_for, operator, schedule, new_lead, slot(1, 9))
    c = client_for(schedule)
    assert c.post(f"/api/meetings/{m['id']}/no-show/").status_code == 400  # hali vaqti kelmagan
    Meeting.objects.filter(id=m["id"]).update(starts_at=timezone.now() - timedelta(hours=1),
                                              ends_at=timezone.now())
    res = c.post(f"/api/meetings/{m['id']}/no-show/")
    assert res.status_code == 200 and res.data["status"] == "no_show"
    task = Task.objects.get(lead_id=lead["id"])
    assert task.responsible == operator and task.text == NO_SHOW_TASK_TEXT
    counts = client_for(operator).get("/api/tasks/counts/").data
    assert counts["today"] + counts["tomorrow"] == 1


def test_reschedule_frees_old_slot(funnel, schedule, operator, new_lead, client_for, slot):
    lead, m = _booked(client_for, operator, schedule, new_lead, slot(1, 9))
    c = client_for(operator)
    res = c.post(f"/api/meetings/{m['id']}/reschedule/", {"starts_at": slot(1, 11).isoformat()}, format="json")
    assert res.status_code == 200 and res.data["reschedule_count"] == 1
    day = slot(1).date().isoformat()
    free = [s["is_free"] for s in c.get(f"/api/meetings/slots/?date={day}").data[0]["slots"]]
    assert free == [True, True, False, True]
    same = c.post(f"/api/meetings/{m['id']}/reschedule/", {"starts_at": slot(1, 11).isoformat()}, format="json")
    assert same.status_code == 200  # o'z slotiga qayta qo'yish mumkin
    ev = LeadEvent.objects.filter(lead_id=lead["id"], kind=EventKind.MEETING_RESCHEDULED).first()
    from django.utils.dateparse import parse_datetime
    assert parse_datetime(ev.data["old"]["starts_at"]) == slot(1, 9)


def test_reschedule_into_busy_slot_keeps_old(funnel, schedule, make_user, new_lead, client_for, slot):
    a = make_user(role=Role.OPERATOR)
    _, m1 = _booked(client_for, a, schedule, new_lead, slot(1, 9))
    lb = new_lead(a, phone="+998905556677")
    book(client_for(a), lb["id"], schedule.id, slot(1, 10))
    res = client_for(a).post(f"/api/meetings/{m1['id']}/reschedule/", {"starts_at": slot(1, 10).isoformat()},
                             format="json")
    assert res.status_code == 409
    m = Meeting.objects.get(id=m1["id"])
    assert m.status == MeetingStatus.SCHEDULED and m.starts_at == slot(1, 9)


def test_reschedule_to_other_manager_moves_lead(funnel, schedule, make_user, operator, new_lead, client_for, slot):
    om2 = make_user(role=Role.OFFICE_MANAGER)
    WorkSchedule.objects.create(office_manager=om2, weekday=slot(1).weekday(), start_time=time(14),
                                end_time=time(16))
    lead, m = _booked(client_for, operator, schedule, new_lead, slot(1, 9))
    res = client_for(operator).post(f"/api/meetings/{m['id']}/reschedule/",
                                    {"starts_at": slot(1, 14).isoformat(), "office_manager": om2.id}, format="json")
    assert res.status_code == 200
    assert Lead.objects.get(id=lead["id"]).office_manager == om2


def test_cancel_needs_reason(funnel, schedule, operator, new_lead, client_for, slot):
    _, m = _booked(client_for, operator, schedule, new_lead, slot(1, 9))
    c = client_for(operator)
    assert c.post(f"/api/meetings/{m['id']}/cancel/", {"reason": ""}, format="json").status_code == 400
    res = c.post(f"/api/meetings/{m['id']}/cancel/", {"reason": "Mijoz kasal"}, format="json")
    assert res.data["status"] == "cancelled"
    assert book(c, m["lead"]["id"], schedule.id, slot(1, 9)).status_code == 201  # slot bo'shadi


def test_repeat_visits_kept_in_history(funnel, schedule, operator, new_lead, client_for, slot):
    lead, m1 = _booked(client_for, operator, schedule, new_lead, slot(1, 9))
    Meeting.objects.filter(id=m1["id"]).update(status=MeetingStatus.ARRIVED)
    book(client_for(operator), lead["id"], schedule.id, slot(3, 9))
    rows = client_for(operator).get(f"/api/meetings/?lead={lead['id']}").data
    assert [r["status"] for r in rows] == ["scheduled", "arrived"]


# ---------- crm bilan bog'liqlik ----------

def test_move_to_meeting_stage_with_dialog(funnel, schedule, operator, new_lead, client_for, slot):
    lead = new_lead(operator)
    c = client_for(operator)
    stage = funnel["stages"]["meeting"].id
    assert c.post(f"/api/leads/{lead['id']}/move/", {"stage": stage}, format="json").status_code == 400
    res = c.post(f"/api/leads/{lead['id']}/move/", {"stage": stage, "meeting": {
        "office_manager": schedule.id, "starts_at": slot(1, 12).isoformat(), "summary": "3 xona"}}, format="json")
    assert res.status_code == 200, res.data
    assert res.data["office_manager"]["id"] == schedule.id
    assert Meeting.objects.get(lead_id=lead["id"]).summary == "3 xona"


def test_failed_move_does_not_book(funnel, schedule, operator, new_lead, client_for, slot):
    lead = new_lead(operator)
    res = client_for(operator).post(f"/api/leads/{lead['id']}/move/", {
        "stage": funnel["stages"]["contact"].id,
        "meeting": {"office_manager": schedule.id, "starts_at": slot(1, 12).isoformat()}}, format="json")
    assert res.status_code == 400
    assert not Meeting.objects.exists()


def test_deactivate_office_manager_transfers_meetings(funnel, schedule, make_user, rop, operator, new_lead,
                                                      client_for, slot):
    heir = make_user(role=Role.OFFICE_MANAGER)
    lead, m = _booked(client_for, operator, schedule, new_lead, slot(1, 9))
    c = client_for(rop)
    assert c.post(f"/api/users/{schedule.id}/deactivate/", {}, format="json").status_code == 400
    res = c.post(f"/api/users/{schedule.id}/deactivate/", {"transfer_to": heir.id}, format="json")
    assert res.status_code == 200, res.data
    assert Meeting.objects.get(id=m["id"]).office_manager == heir
    assert Lead.objects.get(id=lead["id"]).office_manager == heir


def test_deactivate_blocked_when_heir_busy(funnel, schedule, make_user, rop, operator, new_lead, client_for, slot):
    heir = make_user(role=Role.OFFICE_MANAGER)
    _, m = _booked(client_for, operator, schedule, new_lead, slot(1, 9))
    other = new_lead(operator, phone="+998907778899")
    Meeting.objects.create(lead_id=other["id"], office_manager=heir, starts_at=slot(1, 9), ends_at=slot(1, 10))
    res = client_for(rop).post(f"/api/users/{schedule.id}/deactivate/", {"transfer_to": heir.id}, format="json")
    assert res.status_code == 409 and str(m["id"]) in res.data["meetings"]
    schedule.refresh_from_db()
    assert schedule.is_active is True
