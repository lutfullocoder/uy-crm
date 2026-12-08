"""Excel'dan kvartiralarni yuklash va shablon (TZ 3.5: obyekt, kvartira va narxlarni ROP Excel bilan yuklaydi).

Qoidalar:
- Kalit: (loyiha, blok, kvartira raqami). Bor bo'lsa yangilanadi, yo'q bo'lsa yaratiladi.
- Loyiha, blok, podyezd yo'q bo'lsa avtomatik yaratiladi.
- Bron qilingan yoki sotilgan kvartiraning holati Excel orqali o'zgarmaydi (faqat narx/maydon yangilanadi).
- Biror qatorda xato bo'lsa hech narsa saqlanmaydi; dry_run=True — faqat tekshiradi.
"""
import io
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from django.db import transaction
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill

from .models import Apartment, Building, Currency, Entrance, Project, Renovation, UnitKind, UnitStatus
from .services import compute_total

COLUMNS = [
    # (sarlavha, kalit, majburiy, izoh)
    ("Loyiha", "project", True, "Masalan: Yangi Hayot"),
    ("Blok", "building", True, "A blok"),
    ("Podyezd", "entrance", False, "1"),
    ("Qavat", "floor", True, "5"),
    ("Kvartira raqami", "number", True, "45"),
    ("Turi", "kind", False, "kvartira / tijorat / parkovka"),
    ("Xonalar", "rooms", False, "2"),
    ("Maydon m²", "area", True, "62.5"),
    ("m² narxi", "price_per_m2", True, "850"),
    ("Umumiy narx", "total_price", False, "Bo'sh bo'lsa maydon × m² narxi"),
    ("Valyuta", "currency", False, "USD yoki UZS (sukut: USD)"),
    ("Ta'mir", "renovation", False, "karobka / oq karobka / ta'mirli"),
    ("Topshirish muddati", "delivery_date", False, "2027-12-31"),
    ("Holat", "status", False, "bo'sh / sotuvda emas"),
]

KIND_ALIASES = {"kvartira": UnitKind.APARTMENT, "tijorat": UnitKind.COMMERCIAL, "parkovka": UnitKind.PARKING,
                **{k.value: k.value for k in UnitKind}}
RENOVATION_ALIASES = {"karobka": Renovation.SHELL, "oq karobka": Renovation.WHITE_BOX,
                      "qora suvoq": Renovation.WHITE_BOX, "ta'mirli": Renovation.RENOVATED,
                      "tamirli": Renovation.RENOVATED, **{r.value: r.value for r in Renovation}}
STATUS_ALIASES = {"bo'sh": UnitStatus.AVAILABLE, "bosh": UnitStatus.AVAILABLE,
                  "sotuvda emas": UnitStatus.NOT_FOR_SALE, "available": UnitStatus.AVAILABLE,
                  "not_for_sale": UnitStatus.NOT_FOR_SALE}


def template_bytes() -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Kvartiralar"
    ws.append([c[0] for c in COLUMNS])
    for cell, col in zip(ws[1], COLUMNS):
        cell.font = Font(bold=True, color="FFFFFF" if col[2] else "000000")
        cell.fill = PatternFill("solid", fgColor="2F80ED" if col[2] else "D9E2EC")
    ws.append(["Yangi Hayot", "A blok", 1, 5, "45", "kvartira", 2, 62.5, 850, None, "USD", "karobka",
               "2027-12-31", "bo'sh"])
    for i, col in enumerate(COLUMNS, start=1):
        ws.column_dimensions[ws.cell(1, i).column_letter].width = max(14, len(col[0]) + 4)
    help_ws = wb.create_sheet("Yo'riqnoma")
    help_ws.append(["Ustun", "Majburiy", "Izoh"])
    for title, _, required, hint in COLUMNS:
        help_ws.append([title, "ha" if required else "yo'q", hint])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _dec(value, name):
    try:
        d = Decimal(str(value).replace(" ", "").replace(",", "."))
    except InvalidOperation:
        raise ValueError(f"{name}: son bo'lishi kerak") from None
    if not d.is_finite():
        raise ValueError(f"{name}: son bo'lishi kerak")
    return d


def _int(value, name):
    d = _dec(value, name)
    if d != d.to_integral_value():
        raise ValueError(f"{name}: butun son bo'lishi kerak")
    return int(d)


def _date(value):
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value).strip())
    except ValueError:
        raise ValueError("Topshirish muddati: YYYY-MM-DD ko'rinishida") from None


def _parse_row(raw: dict) -> dict:
    row = {}
    for title, key, required, _ in COLUMNS:
        value = raw.get(key)
        if isinstance(value, str):
            value = value.strip()
        if value in (None, ""):
            if required:
                raise ValueError(f"{title}: majburiy")
            continue
        row[key] = value
    out = {"project": str(row["project"]), "building": str(row["building"]),
           "number": str(row["number"]).removesuffix(".0"), "floor": _int(row["floor"], "Qavat"),
           "area": _dec(row["area"], "Maydon"), "price_per_m2": _dec(row["price_per_m2"], "m² narxi")}
    if out["area"] <= 0:
        raise ValueError("Maydon: 0 dan katta bo'lsin")
    if out["price_per_m2"] < 0:
        raise ValueError("m² narxi: manfiy bo'lmasin")
    if "entrance" in row:
        out["entrance"] = _int(row["entrance"], "Podyezd")
    if "rooms" in row:
        out["rooms"] = _int(row["rooms"], "Xonalar")
    out["total_price"] = (_dec(row["total_price"], "Umumiy narx") if "total_price" in row
                          else compute_total(out["area"], out["price_per_m2"]))
    out["currency"] = str(row.get("currency", "USD")).upper()
    if out["currency"] not in Currency.values:
        raise ValueError("Valyuta: USD yoki UZS")
    for key, aliases, title in (("kind", KIND_ALIASES, "Turi"), ("renovation", RENOVATION_ALIASES, "Ta'mir"),
                                ("status", STATUS_ALIASES, "Holat")):
        if key in row:
            value = aliases.get(str(row[key]).lower())
            if value is None:
                raise ValueError(f"{title}: noma'lum qiymat '{row[key]}'")
            out[key] = value
    if "delivery_date" in row:
        out["delivery_date"] = _date(row["delivery_date"])
    return out


def read_rows(file) -> list[dict]:
    try:
        wb = load_workbook(file, read_only=True, data_only=True)
    except Exception:  # noqa: BLE001 — openpyxl turli xatolar beradi
        raise ValueError("Fayl .xlsx formatida emas yoki buzilgan.") from None
    ws = wb.worksheets[0]
    rows = ws.iter_rows(values_only=True)
    header = next(rows, None)
    if not header:
        raise ValueError("Fayl bo'sh.")
    by_title = {c[0].lower(): c[1] for c in COLUMNS}
    keys = [by_title.get(str(h or "").strip().lower()) for h in header]
    missing = [c[0] for c in COLUMNS if c[2] and c[1] not in keys]
    if missing:
        raise ValueError(f"Ustunlar yetishmaydi: {', '.join(missing)}")
    result = []
    for values in rows:
        if values is None or all(v in (None, "") for v in values):
            continue
        result.append({k: v for k, v in zip(keys, values) if k})
    return result


class _DryRun(Exception):
    pass


def import_apartments(file, *, dry_run: bool = False) -> dict:
    """Natija: {"created", "updated", "errors": [{"row", "error"}], "dry_run"}."""
    raw_rows = read_rows(file)
    parsed, errors = [], []
    for i, raw in enumerate(raw_rows, start=2):  # 1-qator — sarlavha
        try:
            parsed.append((i, _parse_row(raw)))
        except ValueError as exc:
            errors.append({"row": i, "error": str(exc)})
    seen = {}
    for i, row in parsed:
        key = (row["project"].lower(), row["building"].lower(), row["number"])
        if key in seen:
            errors.append({"row": i, "error": f"Takror: {seen[key]}-qator bilan bir xil kvartira"})
        seen.setdefault(key, i)
    result = {"created": 0, "updated": 0, "errors": errors, "dry_run": dry_run, "total_rows": len(raw_rows)}
    if errors:
        return result
    try:
        with transaction.atomic():
            for i, row in parsed:
                _upsert(row, result, i)
            if result["errors"]:
                raise _DryRun
            if dry_run:
                raise _DryRun
    except _DryRun:
        if result["errors"]:
            result["created"] = result["updated"] = 0
    return result


def _upsert(row: dict, result: dict, line: int) -> None:
    project, _ = Project.objects.get_or_create(name=row["project"])
    building, _ = Building.objects.get_or_create(project=project, name=row["building"])
    if row["floor"] > building.floors:
        building.floors = row["floor"]
        building.save(update_fields=["floors", "updated_at"])
    entrance = None
    if "entrance" in row:
        entrance, _ = Entrance.objects.get_or_create(building=building, number=row["entrance"])
    fields = {k: row[k] for k in ("floor", "area", "price_per_m2", "total_price", "currency", "kind", "rooms",
                                  "renovation", "delivery_date") if k in row}
    if entrance:
        fields["entrance"] = entrance
    apt = Apartment.objects.select_for_update().filter(building=building, number=row["number"]).first()
    if apt is None:
        Apartment.objects.create(building=building, number=row["number"],
                                 status=row.get("status", UnitStatus.AVAILABLE), **fields)
        result["created"] += 1
        return
    if "status" in row and row["status"] != apt.status:
        if apt.status in (UnitStatus.BOOKED, UnitStatus.SOLD):
            result["errors"].append({"row": line, "error": f"{apt.number}: bron/sotilgan kvartira holatini "
                                                           "Excel orqali o'zgartirib bo'lmaydi"})
            return
        fields["status"] = row["status"]
    for k, v in fields.items():
        setattr(apt, k, v)
    apt.save()
    result["updated"] += 1
