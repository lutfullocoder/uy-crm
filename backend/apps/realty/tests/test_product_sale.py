"""Kvartirasiz sotuv: mahsulot yoki xizmat (kurs, tarif). Universal CRM, docs/UNIVERSAL.md."""
from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction
from rest_framework.exceptions import PermissionDenied

from apps.configurator.models import CompanySettings, Product
from apps.contracts import services as contracts
from apps.crm.models import EventKind, LeadEvent
from apps.realty import services
from apps.realty.models import DealStatus, Sale

pytestmark = pytest.mark.django_db


@pytest.fixture
def course(db):
    return Product.objects.create(name="IELTS 3 oy", price=Decimal("3000000"), currency="UZS")


def test_product_sale_via_api_uses_product_price(client_for, office, course, lead_of):
    lead = lead_of()
    res = client_for(office).post("/api/realty/sales/", {"lead": lead.id, "product": course.id}, format="json")
    assert res.status_code == 201, res.data
    assert res.data["apartment"] is None and res.data["product"] == {"id": course.id, "name": "IELTS 3 oy"}
    assert res.data["subject"] == "IELTS 3 oy"
    assert res.data["price"] == "3000000.00" and res.data["currency"] == "UZS"
    ev = LeadEvent.objects.get(lead=lead, kind=EventKind.SALE_CREATED)
    assert ev.data["product"] == "IELTS 3 oy"


def test_sale_needs_exactly_one_subject(client_for, office, course, apt, lead_of):
    lead = lead_of()
    c = client_for(office)
    none = c.post("/api/realty/sales/", {"lead": lead.id, "price": "100"}, format="json")
    both = c.post("/api/realty/sales/", {"lead": lead.id, "product": course.id, "apartment": apt.id,
                                         "price": "100"}, format="json")
    assert none.status_code == 400 and both.status_code == 400
    assert "product" in none.data


def test_db_rejects_sale_without_subject(office, lead_of):
    with pytest.raises(IntegrityError), transaction.atomic():
        Sale.objects.create(lead=lead_of(), list_price=1, price=1, currency="UZS")


def test_product_discount_limit(office, rop, course, lead_of):
    CompanySettings.objects.update_or_create(pk=1, defaults={"max_discount_percent": Decimal(10)})
    lead = lead_of()
    with pytest.raises(PermissionDenied):
        services.create_product_sale(course, lead, office, price=Decimal("2500000"))  # 16.67%
    s = services.create_product_sale(course, lead, rop, price=Decimal("2500000"))
    assert s.discount_percent == Decimal("16.67")


def test_operator_cannot_sell_product(operator, course, lead_of):
    with pytest.raises(PermissionDenied):
        services.create_product_sale(course, lead_of(), operator)


def test_inactive_product_and_zero_price(office, lead_of):
    free = Product.objects.create(name="Narxsiz", price=0)
    old = Product.objects.create(name="Eski kurs", price=100, is_active=False)
    with pytest.raises(Exception, match="0 dan katta"):
        services.create_product_sale(free, lead_of(), office)
    assert services.create_product_sale(free, lead_of("+998907777777"), office, price=Decimal(500)).price == 500
    with pytest.raises(Exception, match="faol emas"):
        services.create_product_sale(old, lead_of("+998906666666"), office)


def test_move_to_won_stage_with_product_sale(client_for, office, course, funnel, lead_of):
    lead = lead_of()
    url = f"/api/leads/{lead.id}/move/"
    bad = client_for(office).post(url, {"stage": funnel["won"].id}, format="json")
    assert bad.status_code == 400
    ok = client_for(office).post(url, {"stage": funnel["won"].id, "sale": {"product": course.id}}, format="json")
    assert ok.status_code == 200, ok.data
    assert Sale.objects.get(lead=lead).product == course


def test_cancel_product_sale(office, rop, course, lead_of):
    s = services.create_product_sale(course, lead_of(), office)
    services.request_cancel(s, office, reason="Kursga kelmadi", refund_amount=None)
    s = services.approve_cancel(s, rop)
    assert s.status == DealStatus.CANCELLED
    ev = LeadEvent.objects.get(lead=s.lead, kind=EventKind.SALE_CANCELLED)
    assert ev.data["product"] == "IELTS 3 oy"


def test_contract_with_installments_from_product_sale(office, course, lead_of):
    s = services.create_product_sale(course, lead_of(), office)
    c = contracts.create_contract(s, office, down_payment=Decimal("1000000"), months=2, client_name="Ali Valiyev")
    assert c.price == Decimal("3000000") and c.schedule.count() == 3
    values = contracts.template_values(c)
    assert values["product"] == "IELTS 3 oy" and values["apartment_number"] == ""
    assert contracts.pick_template(c) is None  # shablon yo'q — standart hujjat ishlatiladi


def test_dashboard_counts_product_sales(client_for, rop, office, course, lead_of):
    services.create_product_sale(course, lead_of(), office)
    sales = client_for(rop).get("/api/dashboard/", {"period": "today"}).data["sales"]
    assert sales["sales"] == 1 and sales["revenue"] == {"UZS": "3000000.00"}


def test_products_api_rop_edits_others_read(client_for, rop, operator):
    created = client_for(rop).post("/api/config/products/", {"name": "Python kursi", "price": "1500000",
                                                              "currency": "UZS"}, format="json")
    assert created.status_code == 201, created.data
    assert client_for(operator).post("/api/config/products/", {"name": "x"}, format="json").status_code == 403
    names = [p["name"] for p in client_for(operator).get("/api/config/products/").data]
    assert "Python kursi" in names
    client_for(rop).delete(f"/api/config/products/{created.data['id']}/")
    assert Product.objects.get(pk=created.data["id"]).is_active is False  # o'chmaydi, nofaol bo'ladi


def test_realty_disabled_blocks_apartment_deals(client_for, office, apt, lead_of, course):
    """Ko'chmas mulk moduli o'chiq: bron va kvartira sotuvi yo'q, mahsulot sotuvi bor."""
    CompanySettings.objects.update_or_create(pk=1, defaults={"realty_enabled": False})
    lead = lead_of()
    c = client_for(office)
    sale = c.post("/api/realty/sales/", {"lead": lead.id, "apartment": apt.id, "price": "40000"}, format="json")
    booking = c.post("/api/realty/bookings/", {"lead": lead.id, "apartment": apt.id, "amount": "500"},
                     format="json")
    assert sale.status_code == 400 and booking.status_code == 400
    assert "Ko'chmas mulk moduli o'chirilgan" in str(sale.data)
    assert c.post("/api/realty/sales/", {"lead": lead.id, "product": course.id}, format="json").status_code == 201
