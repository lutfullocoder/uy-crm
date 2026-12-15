"""Kvartirasiz sotuv: nima sotilgani matnda (kurs, xizmat, tovar), summa qo'lda. Katalog yo'q (B11)."""
from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.configurator.models import CompanySettings
from apps.contracts import services as contracts
from apps.crm.models import EventKind, LeadEvent
from apps.realty import services
from apps.realty.models import DealStatus, Sale

pytestmark = pytest.mark.django_db

IELTS = dict(title="IELTS 3 oy", price=Decimal("3000000"))


def test_free_sale_via_api(client_for, office, lead_of):
    lead = lead_of()
    res = client_for(office).post("/api/realty/sales/", {"lead": lead.id, "title": "  IELTS 3 oy ",
                                                          "price": "3000000"}, format="json")
    assert res.status_code == 201, res.data
    assert res.data["apartment"] is None and res.data["title"] == "IELTS 3 oy" == res.data["subject"]
    assert res.data["price"] == "3000000.00" and res.data["currency"] == "UZS"
    assert LeadEvent.objects.get(lead=lead, kind=EventKind.SALE_CREATED).data["title"] == "IELTS 3 oy"


def test_free_sale_in_dollars(client_for, office, lead_of):
    res = client_for(office).post("/api/realty/sales/", {"lead": lead_of().id, "title": "Korporativ trening",
                                                          "price": "1200", "currency": "USD"}, format="json")
    assert res.status_code == 201 and res.data["currency"] == "USD"


def test_sale_needs_exactly_one_subject(client_for, office, apt, lead_of):
    lead = lead_of()
    c = client_for(office)
    none = c.post("/api/realty/sales/", {"lead": lead.id, "title": "  ", "price": "100"}, format="json")
    both = c.post("/api/realty/sales/", {"lead": lead.id, "title": "Kurs", "apartment": apt.id,
                                         "price": "100"}, format="json")
    no_price = c.post("/api/realty/sales/", {"lead": lead.id, "title": "Kurs"}, format="json")
    assert none.status_code == both.status_code == no_price.status_code == 400
    assert "title" in none.data and "price" in no_price.data


def test_db_rejects_sale_without_subject(office, lead_of):
    with pytest.raises(IntegrityError), transaction.atomic():
        Sale.objects.create(lead=lead_of(), list_price=1, price=1, currency="UZS")


def test_operator_cannot_sell(operator, lead_of):
    with pytest.raises(PermissionDenied):
        services.create_free_sale(lead_of(), operator, **IELTS)


def test_zero_price_rejected(office, lead_of):
    with pytest.raises(ValidationError, match="0 dan katta"):
        services.create_free_sale(lead_of(), office, title="Kurs", price=Decimal(0))


def test_move_to_won_stage_with_free_sale(client_for, office, funnel, lead_of):
    lead = lead_of()
    url = f"/api/leads/{lead.id}/move/"
    assert client_for(office).post(url, {"stage": funnel["won"].id}, format="json").status_code == 400
    ok = client_for(office).post(url, {"stage": funnel["won"].id,
                                       "sale": {"title": "IELTS 3 oy", "price": "3000000"}}, format="json")
    assert ok.status_code == 200, ok.data
    assert Sale.objects.get(lead=lead).title == "IELTS 3 oy"


def test_cancel_free_sale(office, rop, lead_of):
    s = services.create_free_sale(lead_of(), office, **IELTS)
    services.request_cancel(s, office, reason="Kursga kelmadi", refund_amount=None)
    assert services.approve_cancel(s, rop).status == DealStatus.CANCELLED
    assert LeadEvent.objects.get(lead=s.lead, kind=EventKind.SALE_CANCELLED).data["title"] == "IELTS 3 oy"


def test_contract_with_installments_from_free_sale(office, lead_of):
    s = services.create_free_sale(lead_of(), office, **IELTS)
    c = contracts.create_contract(s, office, down_payment=Decimal("1000000"), months=2, client_name="Ali Valiyev")
    assert c.price == Decimal("3000000") and c.schedule.count() == 3
    values = contracts.template_values(c)
    assert values["product"] == "IELTS 3 oy" and values["apartment_number"] == ""
    assert contracts.pick_template(c) is None  # shablon yo'q — standart hujjat


def test_dashboard_counts_free_sales(client_for, rop, office, lead_of):
    services.create_free_sale(lead_of(), office, **IELTS)
    sales = client_for(rop).get("/api/dashboard/", {"period": "today"}).data["sales"]
    assert sales["sales"] == 1 and sales["revenue"] == {"UZS": "3000000.00"}


def test_products_api_removed(client_for, rop):
    assert client_for(rop).get("/api/config/products/").status_code == 404


def test_realty_disabled_blocks_apartment_deals(client_for, office, apt, lead_of):
    """Ko'chmas mulk moduli o'chiq: bron va kvartira sotuvi yo'q, oddiy sotuv bor."""
    CompanySettings.objects.update_or_create(pk=1, defaults={"realty_enabled": False})
    lead = lead_of()
    c = client_for(office)
    sale = c.post("/api/realty/sales/", {"lead": lead.id, "apartment": apt.id, "price": "40000"}, format="json")
    booking = c.post("/api/realty/bookings/", {"lead": lead.id, "apartment": apt.id, "amount": "500"},
                     format="json")
    assert sale.status_code == 400 and booking.status_code == 400
    assert "Ko'chmas mulk moduli o'chirilgan" in str(sale.data)
    assert c.post("/api/realty/sales/", {"lead": lead.id, "title": "Kurs", "price": "100"},
                  format="json").status_code == 201
