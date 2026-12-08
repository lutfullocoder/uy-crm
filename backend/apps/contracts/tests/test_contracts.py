import io
import threading
import zipfile
from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.utils import timezone

from apps.accounts.models import Role
from apps.activity.models import Task
from apps.automation.models import Notification, NotificationKind
from apps.configurator.models import Pipeline, Stage, StageKind, TaskType
from apps.contracts import docx, services
from apps.contracts.models import Contract, ContractStatus, Payment, PaymentStatus, ScheduleItem
from apps.crm.models import EventKind, LeadEvent
from apps.crm.services import intake_lead
from apps.realty.models import Apartment, Building, DealStatus, Entrance, Project
from apps.realty.services import approve_cancel, create_sale, request_cancel

pytestmark = pytest.mark.django_db
PDF = b"%PDF-1.4 test receipt"


@pytest.fixture
def setup(db, office, rop):
    p = Pipeline.objects.create(name="Sotuv")
    Stage.objects.create(pipeline=p, name="Yangi", order=0)
    Stage.objects.create(pipeline=p, name="Sotib oldi", order=1, kind=StageKind.WON)
    TaskType.objects.create(name="To'lov eslatmasi")
    project = Project.objects.create(name="Yangi Hayot")
    b = Building.objects.create(project=project, name="A blok", floors=9)
    e = Entrance.objects.create(building=b, number=2)
    apt = Apartment.objects.create(building=b, entrance=e, floor=5, number="45", rooms=3, area=Decimal("80"),
                                   price_per_m2=Decimal("1000"), total_price=Decimal("80000"), currency="USD")
    lead = intake_lead(phone="+998901234567", name="Aziz Karimov")[0]
    lead.office_manager = office
    lead.save(update_fields=["office_manager"])
    sale = create_sale(apt, lead, rop, price=Decimal("72000"))
    return {"sale": sale, "lead": lead, "apt": apt}


@pytest.fixture
def contract(setup, office):
    return services.create_contract(setup["sale"], office, down_payment=Decimal("12000"), months=12,
                                    contract_date=date(2026, 1, 31), client_passport="AB1234567")


def receipt(name="chek.pdf", data=PDF):
    return SimpleUploadedFile(name, data, content_type="application/pdf")


# ---------- grafik ----------

def test_schedule_sums_to_price_and_handles_month_end(contract):
    items = list(contract.schedule.order_by("number"))
    assert len(items) == 13 and items[0].number == 0 and items[0].amount == Decimal("12000")
    assert sum(i.amount for i in items) == Decimal("72000")
    assert items[1].due_date == date(2026, 2, 28)  # 31-yanvar + 1 oy
    assert items[2].due_date == date(2026, 3, 31)
    assert contract.number == "2026-0001" and contract.currency == "USD" and contract.price == Decimal("72000")


def test_uneven_division_last_month_takes_remainder():
    items = services.build_schedule(Decimal("1000"), Decimal("0"), 3, date(2026, 1, 1), None)
    assert [a for _, _, a in items] == [Decimal("333.33"), Decimal("333.33"), Decimal("333.34")]


@pytest.mark.parametrize("down,months,field", [
    (Decimal("-1"), 12, "down_payment"),
    (Decimal("80000"), 0, "down_payment"),  # narxdan katta
    (Decimal("1000"), 0, "months"),          # bo'lib to'lanmasa — hammasi boshida
    (Decimal("72000"), 6, "months"),         # hammasi to'langan, oy ortiqcha
    (Decimal("0"), 121, "months"),
])
def test_schedule_validation(down, months, field):
    from rest_framework.exceptions import ValidationError

    with pytest.raises(ValidationError) as e:
        services.build_schedule(Decimal("72000"), down, months, date(2026, 1, 1), None)
    assert field in e.value.detail


def test_lump_sum_contract(setup, office):
    c = services.create_contract(setup["sale"], office, down_payment=Decimal("72000"), months=0)
    assert c.schedule.count() == 1 and c.first_due_date is None


def test_custom_schedule(contract, office, client_for):
    url = f"/api/contracts/{contract.id}/schedule/"
    bad = client_for(office).put(url, {"rows": [{"due_date": "2026-01-31", "amount": "70000"}]}, format="json")
    assert bad.status_code == 400  # jami teng emas
    rows = [{"due_date": "2026-01-31", "amount": "30000"}, {"due_date": "2026-06-01", "amount": "42000"}]
    r = client_for(office).put(url, {"rows": rows}, format="json")
    assert r.status_code == 200, r.data
    assert r.data["down_payment"] == "30000.00" and r.data["months"] == 1 and len(r.data["schedule"]) == 2


def test_contract_numbers_are_sequential_per_year(setup, office, rop):
    apt2 = Apartment.objects.create(building=setup["apt"].building, floor=6, number="46", area=Decimal("50"),
                                    price_per_m2=Decimal("1000"), total_price=Decimal("50000"), currency="UZS")
    lead2 = intake_lead(phone="+998901234568", name="Vali")[0]
    lead2.office_manager = office
    lead2.save(update_fields=["office_manager"])
    sale2 = create_sale(apt2, lead2, rop, price=Decimal("50000"))
    c1 = services.create_contract(setup["sale"], office, down_payment=Decimal("72000"), months=0,
                                  contract_date=date(2026, 3, 1))
    c2 = services.create_contract(sale2, office, down_payment=Decimal("50000"), months=0,
                                  contract_date=date(2026, 3, 2))
    assert (c1.number, c2.number) == ("2026-0001", "2026-0002")
    assert c2.currency == "UZS"  # valyuta sotuvdan — qayta hisoblanmaydi


# ---------- API va ruxsat ----------

def test_create_via_api_and_one_contract_per_sale(client_for, setup, office):
    data = {"sale": setup["sale"].id, "down_payment": "12000", "months": 12, "client_passport": "AB1234567"}
    r = client_for(office).post("/api/contracts/", data, format="json")
    assert r.status_code == 201, r.data
    assert r.data["client_name"] == "Aziz Karimov" and r.data["status"] == "draft"
    assert r.data["totals"]["remaining"] == "72000.00" and len(r.data["schedule"]) == 13
    assert "Yangi Hayot" in r.data["apartment"]
    assert client_for(office).post("/api/contracts/", data, format="json").status_code == 400
    assert LeadEvent.objects.filter(lead=setup["lead"], kind=EventKind.CONTRACT_CREATED).exists()


def test_operator_cannot_create_and_others_cannot_see(client_for, setup, operator, make_user, contract):
    r = client_for(operator).post("/api/contracts/", {"sale": setup["sale"].id, "down_payment": "0",
                                                      "months": 12}, format="json")
    assert r.status_code in (403, 404)
    other_office = make_user(role=Role.OFFICE_MANAGER)
    assert client_for(other_office).get("/api/contracts/").data["count"] == 0
    assert client_for(other_office).get(f"/api/contracts/{contract.id}/").status_code == 404


def test_signed_contract_terms_are_frozen(client_for, contract, office):
    url = f"/api/contracts/{contract.id}/"
    assert client_for(office).patch(url, {"months": 24}, format="json").status_code == 200
    assert Contract.objects.get().schedule.count() == 25
    assert client_for(office).post(f"{url}sign/").status_code == 200
    assert client_for(office).patch(url, {"months": 6}, format="json").status_code == 400
    assert client_for(office).patch(url, {"note": "mijoz kechroq to'laydi"}, format="json").status_code == 200
    assert client_for(office).delete(url).status_code == 400
    assert client_for(office).put(f"{url}schedule/", {"rows": []}, format="json").status_code == 400


def test_draft_can_be_deleted(client_for, contract, office):
    assert client_for(office).delete(f"/api/contracts/{contract.id}/").status_code == 204
    assert not Contract.objects.exists()


# ---------- hujjat ----------

def test_generate_default_document(client_for, contract, office):
    r = client_for(office).post(f"/api/contracts/{contract.id}/generate/")
    assert r.status_code == 200 and r.data["has_document"] is True
    f = client_for(office).get(f"/api/contracts/{contract.id}/document/")
    assert f.status_code == 200
    xml = zipfile.ZipFile(io.BytesIO(b"".join(f.streaming_content))).read("word/document.xml").decode()
    assert "Aziz Karimov" in xml and "2026-0001" in xml and "AB1234567" in xml
    assert "Yangi Hayot" in xml and "45-xonadon" in xml and "72000.00 USD" in xml
    assert "<w:br/>" in xml  # grafik qatorlari alohida
    assert "{{" not in xml


def test_placeholder_split_across_runs_is_filled():
    par = ('<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Mijoz: {{cli</w:t></w:r>'
           '<w:r><w:t>ent_name}} &amp; {{unknown}}</w:t></w:r></w:p>')
    out = docx._fill_paragraph(par, {"client_name": "O'tkir <Ali>"})
    assert "Mijoz: O'tkir &lt;Ali&gt; &amp; {{unknown}}" in out  # noma'lum belgi o'zgarmaydi
    assert out.count("<w:b/>") == 1


def test_template_upload_validates_placeholders(client_for, rop, office, setup, contract):
    good = docx.default_template()
    r = client_for(rop).post("/api/contract-templates/",
                             {"name": "Asosiy", "file": SimpleUploadedFile("s.docx", good)}, format="multipart")
    assert r.status_code == 201, r.data
    assert "client_name" in r.data["placeholders"]

    buf = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(good)) as src, zipfile.ZipFile(buf, "w") as dst:
        for name in src.namelist():
            data = src.read(name)
            if name == "word/document.xml":
                data = data.replace(b"{{client_name}}", b"{{mijoz_ismi}}")
            dst.writestr(name, data)
    r = client_for(rop).post("/api/contract-templates/",
                             {"name": "Xato", "file": SimpleUploadedFile("x.docx", buf.getvalue())},
                             format="multipart")
    assert r.status_code == 400 and "mijoz_ismi" in str(r.data)
    r = client_for(rop).post("/api/contract-templates/",
                             {"name": "Xato", "file": SimpleUploadedFile("x.docx", b"not a zip")},
                             format="multipart")
    assert r.status_code == 400
    assert client_for(office).post("/api/contract-templates/",
                                   {"name": "O", "file": SimpleUploadedFile("s.docx", good)},
                                   format="multipart").status_code == 403
    assert client_for(office).post(f"/api/contracts/{contract.id}/generate/").status_code == 200  # yuklangan shablon


# ---------- to'lovlar ----------

def pay(client, contract, amount, **kw):
    data = {"contract": contract.id, "amount": amount, "paid_at": timezone.localdate().isoformat(), "method": "cash",
            **kw}
    if "receipt" not in kw:
        data["receipt"] = receipt()
    return client.post("/api/payments/", data, format="multipart")


def test_payment_flow_office_enters_rop_approves(client_for, contract, office, rop):
    services.sign_contract(contract, office)
    r = pay(client_for(office), contract, "12000")
    assert r.status_code == 201, r.data
    assert r.data["status"] == "pending" and r.data["currency"] == "USD" and r.data["has_receipt"]
    assert Notification.objects.filter(user=rop, kind=NotificationKind.PAYMENT_PENDING).exists()
    c = client_for(office).get(f"/api/contracts/{contract.id}/").data
    assert c["totals"]["pending"] == "12000.00" and c["totals"]["paid"] == "0.00"

    pid = r.data["id"]
    assert client_for(office).post(f"/api/payments/{pid}/approve/").status_code == 403
    assert client_for(rop).post(f"/api/payments/{pid}/approve/").status_code == 200
    assert client_for(rop).post(f"/api/payments/{pid}/approve/").status_code == 400  # ikki marta emas
    c = client_for(office).get(f"/api/contracts/{contract.id}/").data
    assert c["totals"]["paid"] == "12000.00" and c["totals"]["remaining"] == "60000.00"
    assert c["schedule"][0]["state"] == "paid" and c["schedule"][1]["state"] in ("upcoming", "overdue")
    assert Notification.objects.filter(user=office, kind=NotificationKind.PAYMENT_REVIEWED).exists()
    f = client_for(office).get(f"/api/payments/{pid}/receipt/")
    assert f.status_code == 200 and b"".join(f.streaming_content) == PDF


def test_payments_allocate_across_schedule_and_complete(client_for, contract, office, rop):
    services.sign_contract(contract, rop)
    assert pay(client_for(rop), contract, "17000").status_code == 201  # ROP kiritsa darhol tasdiqlanadi
    items = list(ScheduleItem.objects.filter(contract=contract).order_by("due_date"))
    assert items[0].paid_amount == Decimal("12000") and items[1].paid_amount == Decimal("5000")
    assert pay(client_for(rop), contract, "55000").status_code == 201
    contract.refresh_from_db()
    assert contract.status == ContractStatus.COMPLETED
    assert LeadEvent.objects.filter(kind=EventKind.CONTRACT_COMPLETED).exists()
    assert pay(client_for(rop), contract, "1").status_code == 400  # yakunlangan


def test_overpayment_counts_pending(client_for, contract, office):
    services.sign_contract(contract, office)
    assert pay(client_for(office), contract, "70000").status_code == 201
    r = pay(client_for(office), contract, "2001")
    assert r.status_code == 400 and "2000.00" in str(r.data)


def test_payment_rules(client_for, contract, office, rop, operator):
    assert pay(client_for(office), contract, "100").status_code == 400  # imzolanmagan
    services.sign_contract(contract, office)
    assert pay(client_for(office), contract, "100", receipt=receipt("x.pdf", b"MZ\x90\x00 exe")).status_code == 400
    r = client_for(office).post("/api/payments/", {"contract": contract.id, "amount": "100",
                                                   "paid_at": timezone.localdate().isoformat()}, format="multipart")
    assert r.status_code == 400 and "receipt" in r.data  # ofis menejeri chek yuklashi shart
    future = (timezone.localdate() + timedelta(days=2)).isoformat()
    assert pay(client_for(office), contract, "100", paid_at=future).status_code == 400
    assert pay(client_for(operator), contract, "100").status_code in (403, 404)


def test_reject_payment_needs_reason(client_for, contract, office, rop):
    services.sign_contract(contract, office)
    pid = pay(client_for(office), contract, "500").data["id"]
    assert client_for(rop).post(f"/api/payments/{pid}/reject/", {"reason": ""}, format="json").status_code == 400
    r = client_for(rop).post(f"/api/payments/{pid}/reject/", {"reason": "Chek o'qilmaydi"}, format="json")
    assert r.status_code == 200 and r.data["status"] == "rejected"
    assert pay(client_for(office), contract, "72000").status_code == 201  # rad etilgan hisobga kirmaydi


@pytest.mark.django_db(transaction=True)
def test_concurrent_payments_cannot_overpay(setup, office):
    contract = services.create_contract(setup["sale"], office, down_payment=Decimal("72000"), months=0)
    services.sign_contract(contract, office)
    results = []

    def worker():
        try:
            services.add_payment(contract, office, amount=Decimal("40000"), paid_at=timezone.localdate(),
                                 method="cash", receipt=receipt())
            results.append("ok")
        except Exception as exc:  # noqa: BLE001
            results.append(type(exc).__name__)
        finally:
            connection.close()

    threads = [threading.Thread(target=worker) for _ in range(2)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert results.count("ok") == 1
    assert Payment.objects.exclude(status=PaymentStatus.REJECTED).count() == 1


# ---------- bekor qilish va eslatmalar ----------

def test_sale_cancel_cancels_contract(setup, contract, office, rop):
    request_cancel(setup["sale"], office, reason="Mijoz voz kechdi", refund_amount=Decimal("0"))
    approve_cancel(setup["sale"], rop)
    contract.refresh_from_db()
    assert contract.status == ContractStatus.CANCELLED and "voz kechdi" in contract.cancel_reason
    assert setup["sale"].__class__.objects.get().status == DealStatus.CANCELLED


def test_reminder_three_days_before_and_overdue_task(contract, office, rop):
    services.sign_contract(contract, office)
    first = contract.schedule.get(number=1)  # 2026-02-28
    assert services.remind_upcoming_payments(today=date(2026, 2, 24)) == 0  # 4 kun qoldi
    # boshlang'ich to'lov (31-yanvar) muddati o'tgan, lekin eslatma faqat oldindan
    assert services.remind_upcoming_payments(today=date(2026, 2, 25)) == 1
    assert services.remind_upcoming_payments(today=date(2026, 2, 26)) == 0  # bir marta
    n = Notification.objects.get(user=office, kind=NotificationKind.PAYMENT_DUE)
    assert "28.02.2026" in n.text and "5000.00 USD" in n.text

    created = services.handle_overdue_payments(today=date(2026, 3, 1))
    assert created == 2  # boshlang'ich va fevral
    tasks = Task.objects.filter(lead=contract.lead, responsible=office)
    assert tasks.count() == 2 and tasks.first().task_type.name == "To'lov eslatmasi"
    assert services.handle_overdue_payments(today=date(2026, 3, 2)) == 0
    first.refresh_from_db()
    assert first.overdue_task_at is not None


def test_debt_filter(client_for, contract, office, rop):
    services.sign_contract(contract, office)  # boshlang'ich to'lov 2026-01-31 — bugun muddati o'tgan
    assert client_for(rop).get("/api/contracts/?debt=true").data["count"] == 1
    pay(client_for(rop), contract, "12000")
    assert client_for(rop).get("/api/contracts/?debt=true").data["count"] == (
        1 if contract.schedule.filter(number=1, due_date__lt=timezone.localdate()).exists() else 0)


def test_dashboard_finance_block(client_for, contract, office, rop):
    services.sign_contract(contract, office)
    pay(client_for(rop), contract, "15000")          # tasdiqlangan: boshlang'ich + 3000
    pay(client_for(office), contract, "1000")        # tasdiq kutmoqda
    fin = client_for(rop).get("/api/dashboard/", {"period": "today"}).data["finance"]
    assert fin["contracts_signed"] == 1 and fin["received"] == {"USD": "15000.00"}
    assert fin["pending_approval"] == 1
    # bugungi kunga qadar muddati o'tgan oylar qarzi (shartnoma 2026-01-31 dan)
    overdue = sum((i.remaining for i in contract.schedule.all() if i.due_date < timezone.localdate()), Decimal(0))
    assert fin["overdue"] == ({"USD": str(overdue)} if overdue else {})
    other = client_for(office).get("/api/dashboard/").data["finance"]
    assert other["received"] == {"USD": "15000.00"}  # ofis menejeri o'z mijozlari bo'yicha
