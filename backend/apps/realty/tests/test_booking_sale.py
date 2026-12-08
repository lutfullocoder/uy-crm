import threading
from datetime import timedelta
from decimal import Decimal

import pytest
from django.db import connection
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from apps.configurator.models import CompanySettings
from apps.crm.models import EventKind, LeadEvent
from apps.realty import services
from apps.realty.models import Booking, DealStatus, Sale, UnitStatus

pytestmark = pytest.mark.django_db


def refresh(obj):
    obj.refresh_from_db()
    return obj


# ---------- bron ----------

def test_office_manager_books_apartment_via_api(client_for, office, apt, lead_of):
    lead = lead_of()
    res = client_for(office).post("/api/realty/bookings/", {"lead": lead.id, "apartment": apt.id, "amount": "1000"},
                                  format="json")
    assert res.status_code == 201, res.data
    assert res.data["currency"] == "USD" and res.data["status"] == "active"
    assert refresh(apt).status == UnitStatus.BOOKED
    assert LeadEvent.objects.filter(lead=lead, kind=EventKind.BOOKING_CREATED).exists()
    expires = Booking.objects.get().expires_at
    assert abs(expires - (timezone.now() + timedelta(days=3))) < timedelta(minutes=1)


def test_operator_cannot_book(client_for, operator, apt, funnel):
    from apps.crm.services import intake_lead

    lead = intake_lead(phone="+998901112233", responsible=operator)[0]
    res = client_for(operator).post("/api/realty/bookings/", {"lead": lead.id, "apartment": apt.id, "amount": "1"},
                                    format="json")
    assert res.status_code == 403
    assert refresh(apt).status == UnitStatus.AVAILABLE


def test_office_manager_cannot_book_foreign_lead(client_for, make_user, office, apt, lead_of):
    from apps.accounts.models import Role

    other = lead_of(manager=make_user(role=Role.OFFICE_MANAGER))
    res = client_for(office).post("/api/realty/bookings/", {"lead": other.id, "apartment": apt.id, "amount": "1"},
                                  format="json")
    assert res.status_code == 404


def test_booked_apartment_is_locked(office, apt, lead_of):
    services.create_booking(apt, lead_of(), office, amount=Decimal(500))
    with pytest.raises(services.UnitTaken):
        services.create_booking(apt, lead_of("+998907654321"), office, amount=Decimal(500))


def test_longer_booking_only_rop(office, rop, apt, lead_of):
    with pytest.raises(PermissionDenied):
        services.create_booking(apt, lead_of(), office, amount=Decimal(1), days=10)
    b = services.create_booking(apt, lead_of(), rop, amount=Decimal(1), days=10)
    assert b.expires_at > timezone.now() + timedelta(days=9)


def test_extend_only_rop(office, rop, apt, lead_of):
    b = services.create_booking(apt, lead_of(), office, amount=Decimal(1))
    with pytest.raises(PermissionDenied):
        services.extend_booking(b, office, 2)
    old = b.expires_at
    b = services.extend_booking(b, rop, 2)
    assert b.expires_at - old == timedelta(days=2) and b.extended_count == 1


def test_expired_booking_frees_apartment(client_for, office, apt, lead_of):
    lead = lead_of()
    b = services.create_booking(apt, lead, office, amount=Decimal(1))
    Booking.objects.filter(pk=b.pk).update(expires_at=timezone.now() - timedelta(minutes=1))
    # shaxmatka ochilganda o'zi tekshiradi
    res = client_for(office).get(f"/api/realty/buildings/{apt.building_id}/chessboard/")
    assert res.status_code == 200
    assert refresh(b).status == DealStatus.EXPIRED and refresh(apt).status == UnitStatus.AVAILABLE
    assert LeadEvent.objects.filter(lead=lead, kind=EventKind.BOOKING_EXPIRED).exists()
    # endi boshqa mijoz bron qila oladi
    services.create_booking(apt, lead_of("+998907654321"), office, amount=Decimal(1))


@pytest.mark.django_db(transaction=True)
def test_parallel_booking_only_one_wins(funnel, office, building):
    from apps.crm.services import intake_lead

    apt = building.apartments.first()
    leads = [intake_lead(phone=f"+99890000000{i}")[0] for i in range(4)]
    ok, taken, other = [], [], []

    def worker(lead):
        try:
            services.create_booking(apt, lead, office, amount=Decimal(100))
            ok.append(lead.id)
        except services.UnitTaken:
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
    assert Booking.objects.filter(status=DealStatus.ACTIVE).count() == 1


# ---------- bekor qilish ----------

def test_cancel_request_then_rop_approves(client_for, office, rop, apt, lead_of):
    lead = lead_of()
    b = services.create_booking(apt, lead, office, amount=Decimal(1000))
    url = f"/api/realty/bookings/{b.id}/"
    res = client_for(office).post(url + "cancel/", {"reason": "Fikridan qaytdi", "refund_amount": "800"},
                                  format="json")
    assert res.status_code == 200 and res.data["status"] == "active" and res.data["cancel_requested_at"]
    assert refresh(apt).status == UnitStatus.BOOKED  # tasdiqsiz bo'shamaydi
    assert client_for(office).post(url + "approve-cancel/").status_code == 403
    pending = client_for(rop).get("/api/realty/bookings/?cancel_requested=1").data["results"]
    assert [x["id"] for x in pending] == [b.id]
    res = client_for(rop).post(url + "approve-cancel/")
    assert res.status_code == 200 and res.data["status"] == "cancelled" and res.data["refund_amount"] == "800.00"
    assert refresh(apt).status == UnitStatus.AVAILABLE
    assert LeadEvent.objects.filter(lead=lead, kind=EventKind.BOOKING_CANCELLED).exists()


def test_rop_rejects_cancel(office, rop, apt, lead_of):
    b = services.create_booking(apt, lead_of(), office, amount=Decimal(1))
    services.request_cancel(b, office, reason="x", refund_amount=None)
    b = services.reject_cancel(b, rop)
    assert b.status == DealStatus.ACTIVE and b.cancel_requested_at is None
    assert refresh(apt).status == UnitStatus.BOOKED


def test_cancel_needs_reason(office, apt, lead_of):
    from rest_framework.exceptions import ValidationError

    b = services.create_booking(apt, lead_of(), office, amount=Decimal(1))
    with pytest.raises(ValidationError):
        services.request_cancel(b, office, reason=" ", refund_amount=None)


def test_rop_cancel_is_immediate(rop, apt, lead_of):
    b = services.create_booking(apt, lead_of(), rop, amount=Decimal(1))
    b = services.request_cancel(b, rop, reason="Xato", refund_amount=Decimal(1))
    assert b.status == DealStatus.CANCELLED and refresh(apt).status == UnitStatus.AVAILABLE


# ---------- sotuv ----------

def test_sale_converts_own_booking(client_for, office, apt, lead_of):
    lead = lead_of()
    b = services.create_booking(apt, lead, office, amount=Decimal(1000))
    res = client_for(office).post("/api/realty/sales/", {"lead": lead.id, "apartment": apt.id, "price": "40000"},
                                  format="json")
    assert res.status_code == 201, res.data
    assert res.data["booking"] == b.id and res.data["discount_percent"] == "0.00"
    assert refresh(b).status == DealStatus.CONVERTED and refresh(apt).status == UnitStatus.SOLD


def test_cannot_sell_apartment_booked_by_other(office, apt, lead_of):
    services.create_booking(apt, lead_of(), office, amount=Decimal(1))
    with pytest.raises(services.UnitTaken):
        services.create_sale(apt, lead_of("+998907654321"), office, price=Decimal(40000))


def test_discount_over_limit_only_rop(office, rop, apt, lead_of):
    CompanySettings.objects.update_or_create(pk=1, defaults={"max_discount_percent": Decimal(5)})
    lead = lead_of()
    with pytest.raises(PermissionDenied):
        services.create_sale(apt, lead, office, price=Decimal(37000))  # 7.5%
    s = services.create_sale(apt, lead, office, price=Decimal(38000))  # 5%
    assert s.discount_percent == Decimal("5.00") and s.list_price == Decimal(40000)


def test_rop_can_give_bigger_discount(rop, apt, lead_of):
    s = services.create_sale(apt, lead_of(), rop, price=Decimal(30000))
    assert s.discount_percent == Decimal("25.00")


def test_sale_cancel_frees_apartment(office, rop, apt, lead_of):
    s = services.create_sale(apt, lead_of(), office, price=Decimal(40000))
    services.request_cancel(s, office, reason="Shartnoma bekor", refund_amount=Decimal(40000))
    s = services.approve_cancel(s, rop)
    assert s.status == DealStatus.CANCELLED and refresh(apt).status == UnitStatus.AVAILABLE


def test_closed_lead_cannot_book(office, apt, lead_of):
    from rest_framework.exceptions import ValidationError

    lead = lead_of()
    lead.closed_at = timezone.now()
    lead.save(update_fields=["closed_at"])
    with pytest.raises(ValidationError):
        services.create_booking(apt, lead, office, amount=Decimal(1))


# ---------- voronka ----------

def test_move_to_booked_stage_requires_booking_and_creates_it(client_for, office, funnel, apt, lead_of):
    lead = lead_of()
    url = f"/api/leads/{lead.id}/move/"
    res = client_for(office).post(url, {"stage": funnel["booked"].id}, format="json")
    assert res.status_code == 400
    res = client_for(office).post(url, {"stage": funnel["booked"].id,
                                        "booking": {"apartment": apt.id, "amount": "500"}}, format="json")
    assert res.status_code == 200, res.data
    assert Booking.objects.get(lead=lead).status == DealStatus.ACTIVE
    res = client_for(office).post(url, {"stage": funnel["won"].id,
                                        "sale": {"apartment": apt.id, "price": "40000"}}, format="json")
    assert res.status_code == 200, res.data
    assert Sale.objects.get(lead=lead).booking_id == Booking.objects.get(lead=lead).id


def test_failed_move_rolls_back_booking(client_for, office, funnel, apt, lead_of):
    """Sotuv bosqichiga o'tish rad etilsa (sotuv yo'q), dialogdagi bron ham saqlanmaydi."""
    lead = lead_of()
    res = client_for(office).post(f"/api/leads/{lead.id}/move/", {
        "stage": funnel["won"].id, "booking": {"apartment": apt.id, "amount": "500"}}, format="json")
    assert res.status_code == 400
    assert not Booking.objects.exists() and refresh(apt).status == UnitStatus.AVAILABLE


def test_lists_scoped_by_role(client_for, office, make_user, rop, apt, building, lead_of):
    from apps.accounts.models import Role

    om2 = make_user(role=Role.OFFICE_MANAGER)
    services.create_booking(apt, lead_of(), office, amount=Decimal(1))
    services.create_booking(building.apartments.get(number="102"), lead_of("+998907654321", om2), om2,
                            amount=Decimal(1))
    assert client_for(office).get("/api/realty/bookings/").data["count"] == 1
    assert client_for(rop).get("/api/realty/bookings/").data["count"] == 2
