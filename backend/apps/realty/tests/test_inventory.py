import io
from decimal import Decimal

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from openpyxl import Workbook, load_workbook

from apps.realty import excel, services
from apps.realty.models import Apartment, Building, UnitStatus

pytestmark = pytest.mark.django_db
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def xlsx(rows):
    wb = Workbook()
    ws = wb.active
    ws.append([c[0] if isinstance(c, tuple) else c for c in excel.COLUMNS])
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return SimpleUploadedFile("k.xlsx", buf.getvalue(), content_type=XLSX)


def row(number="11", floor=1, area=50, ppm=900, total=None, status="Bo'sh", block="B"):
    return ["Yangi JK", block, 1, floor, number, "Kvartira", 2, area, ppm, total, "USD", "Karobka", None, status]


# ---------- CRUD va ruxsat ----------

def test_only_rop_edits_inventory(client_for, office, rop, building):
    apt = building.apartments.first()
    url = f"/api/realty/apartments/{apt.id}/"
    assert client_for(office).get(url).status_code == 200
    assert client_for(office).patch(url, {"price_per_m2": "1"}, format="json").status_code == 403
    res = client_for(rop).patch(url, {"price_per_m2": "1100"}, format="json")
    assert res.status_code == 200 and res.data["total_price"] == "44000.00"


def test_status_booked_not_settable_by_hand(client_for, rop, building):
    apt = building.apartments.first()
    url = f"/api/realty/apartments/{apt.id}/"
    assert client_for(rop).patch(url, {"status": "sold"}, format="json").status_code == 400
    assert client_for(rop).patch(url, {"status": "not_for_sale"}, format="json").status_code == 200


def test_create_apartment_computes_total(client_for, rop, building):
    res = client_for(rop).post("/api/realty/apartments/", {
        "building": building.id, "floor": 3, "number": "399", "rooms": 3, "area": "75.5",
        "price_per_m2": "1000", "currency": "USD"}, format="json")
    assert res.status_code == 201, res.data
    assert res.data["total_price"] == "75500.00"


def test_apartment_filters(client_for, operator, building):
    c = client_for(operator)
    assert c.get(f"/api/realty/apartments/?building={building.id}&rooms=2").data["count"] == 3
    assert c.get("/api/realty/apartments/?area_min=50&price_max=60000").data["count"] == 3
    assert c.get("/api/realty/apartments/?floor=2").data["count"] == 2
    assert c.get("/api/realty/apartments/?price_min=abc").status_code == 400


def test_buildings_list_has_counts(client_for, office, building, lead_of):
    services.create_booking(building.apartments.first(), lead_of(), office, amount=Decimal(1))
    data = client_for(office).get("/api/realty/buildings/").data
    assert data[0]["counts"] == {"available": 5, "booked": 1, "sold": 0, "not_for_sale": 0, "total": 6}


def test_chessboard_layout_and_filter_flags(client_for, operator, building, django_assert_max_num_queries):
    c = client_for(operator)
    with django_assert_max_num_queries(8):
        res = c.get(f"/api/realty/buildings/{building.id}/chessboard/?rooms=2")
    assert res.status_code == 200
    assert [f["floor"] for f in res.data["floors"]] == [3, 2, 1]  # yuqoridan pastga
    units = [u for f in res.data["floors"] for u in f["units"]]
    assert len(units) == 6  # mos kelmaganlar ham joyida qoladi
    assert {u["number"] for u in units if u["matches"]} == {"102", "202", "302"}


def test_installment(client_for, operator, apt):
    res = client_for(operator).get(f"/api/realty/apartments/{apt.id}/installment/?down_payment=10000&months=12,7")
    assert res.status_code == 200
    m12, m7 = res.data
    assert m12["monthly"] == "2500.00" and m12["last_month"] == "2500.00" and m12["down_payment_percent"] == "25.00"
    # 30000 / 7 = 4285.71 × 6 + 4285.74
    assert m7["monthly"] == "4285.71" and m7["last_month"] == "4285.74"
    assert Decimal(m7["monthly"]) * 6 + Decimal(m7["last_month"]) == Decimal(30000)
    bad = client_for(operator).get(f"/api/realty/apartments/{apt.id}/installment/?down_payment=99999")
    assert bad.status_code == 400


def test_apartment_with_history_cannot_be_deleted(client_for, rop, office, apt, lead_of):
    services.create_booking(apt, lead_of(), office, amount=Decimal(1))
    assert client_for(rop).delete(f"/api/realty/apartments/{apt.id}/").status_code == 409


def test_layout_upload_and_private_download(client_for, rop, office, apt, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    url = f"/api/realty/apartments/{apt.id}/layout/"
    png = SimpleUploadedFile("plan.png", b"\x89PNG fake", content_type="image/png")
    assert client_for(office).post(url, {"file": png}, format="multipart").status_code == 403
    png.seek(0)
    res = client_for(rop).post(url, {"file": png}, format="multipart")
    assert res.status_code == 200 and res.data["layout_url"] == url
    assert client_for(office).get(url).status_code == 200
    assert client_for().get(url).status_code == 401
    exe = SimpleUploadedFile("x.exe", b"MZ", content_type="application/octet-stream")
    assert client_for(rop).post(url, {"file": exe}, format="multipart").status_code == 400


# ---------- Excel ----------

def test_template_download(client_for, rop, operator):
    assert client_for(operator).get("/api/realty/import-template/").status_code == 403
    res = client_for(rop).get("/api/realty/import-template/")
    assert res.status_code == 200 and res["Content-Type"] == XLSX
    ws = load_workbook(io.BytesIO(res.content)).active
    assert ws.cell(1, 1).value.startswith("Loyiha")


def test_import_dry_run_then_real(client_for, rop, db):
    rows = [row("11"), row("12", total=48000), row("21", floor=2)]
    c = client_for(rop)
    res = c.post("/api/realty/import/", {"file": xlsx(rows), "dry_run": True}, format="multipart")
    assert res.status_code == 200, res.data
    assert res.data["created"] == 3 and res.data["dry_run"] is True
    assert not Apartment.objects.exists()
    res = c.post("/api/realty/import/", {"file": xlsx(rows)}, format="multipart")
    assert res.status_code == 200 and res.data["created"] == 3
    b = Building.objects.get(name="B")
    assert b.project.name == "Yangi JK" and b.entrances.count() == 1
    assert Apartment.objects.get(number="11").total_price == Decimal(45000)
    assert Apartment.objects.get(number="12").total_price == Decimal(48000)
    # qayta yuklash — yangilaydi, ikki marta yaratmaydi
    res = c.post("/api/realty/import/", {"file": xlsx([row("11", ppm=1000)])}, format="multipart")
    assert res.data["updated"] == 1 and Apartment.objects.count() == 3
    assert Apartment.objects.get(number="11").total_price == Decimal(50000)


def test_import_errors_save_nothing(client_for, rop, db):
    rows = [row("11"), row("12", area="abc"), row("13", floor=None)]
    res = client_for(rop).post("/api/realty/import/", {"file": xlsx(rows)}, format="multipart")
    assert res.status_code == 400
    assert {e["row"] for e in res.data["errors"]} == {3, 4}
    assert not Apartment.objects.exists()


def test_import_cannot_touch_booked_status(client_for, rop, office, lead_of, db):
    client_for(rop).post("/api/realty/import/", {"file": xlsx([row("11")])}, format="multipart")
    apt = Apartment.objects.get(number="11")
    services.create_booking(apt, lead_of(), office, amount=Decimal(1))
    res = client_for(rop).post("/api/realty/import/", {"file": xlsx([row("11", status="Bo'sh", ppm=1)])},
                               format="multipart")
    apt.refresh_from_db()
    assert res.status_code == 400 and res.data["errors"][0]["row"] == 2
    assert apt.status == UnitStatus.BOOKED and apt.price_per_m2 == 900  # hech narsa saqlanmadi


def test_import_rejects_garbage_file(client_for, rop):
    f = SimpleUploadedFile("x.xlsx", b"not excel", content_type=XLSX)
    assert client_for(rop).post("/api/realty/import/", {"file": f}, format="multipart").status_code == 400
