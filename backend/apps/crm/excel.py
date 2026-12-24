"""Eski lidlar bazasini Excel'dan yuklash (TZ 3.5 "Excel'dan import", 13 "takror raqamni o'tkazib yuborish").

Qoidalar:
- Faqat ROP. Avval dry_run=True bilan tekshiriladi, keyin yuklanadi.
- Bazada yoki faylning o'zida bor raqam yangi lid ochmaydi — qator o'tkazib yuboriladi va ro'yxatda ko'rsatiladi.
- Biror qatorda xato bo'lsa hech narsa saqlanmaydi.
- Import taqsimlash va avtomatik vazifalarni ishga tushirmaydi (eski baza operatorlarga birdan tushmasin):
  mas'ul ustuni bo'sh lidlarni ROP keyin ro'yxatdan ommaviy amal bilan biriktiradi.
- Qo'shimcha maydonlar: sarlavhasi maydon nomi yoki kodi bilan bir xil ustunlar avtomatik o'qiladi.
"""
import io
from datetime import date, datetime, time

from django.db import transaction
from django.utils import timezone
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from rest_framework.exceptions import ValidationError

from apps.accounts.models import Role, User
from apps.configurator.models import CustomField, ReferenceItem, ReferenceKind, StageKind
from apps.configurator.services import validate_custom_data

from .models import Contact, ContactPhone, EventKind, Lead, LeadEvent, StageHistory
from .services import LOSS_REASON_KINDS, _ref, _user_ref, clean_phone, default_pipeline, first_stage

MAX_ROWS = 10_000

COLUMNS = [
    # (sarlavha, kalit, majburiy, izoh)
    ("Telefon", "phone", True, "+998 90 123 45 67 yoki 901234567"),
    ("Ism", "name", False, "Mijoz ismi"),
    ("Qo'shimcha telefon", "phone2", False, "Ikkinchi raqam"),
    ("Manba", "source", False, "Sozlamalardagi manba nomi, masalan: Instagram target"),
    ("Kampaniya", "campaign", False, "Reklama nomi"),
    ("Mas'ul operator", "responsible", False, "Login yoki to'liq ism. Bo'sh bo'lsa — biriktirilmagan"),
    ("Etap", "stage", False, "Etap nomi. Bo'sh bo'lsa — birinchi etap"),
    ("Yo'qotish sababi", "loss_reason", False, "Yopilgan etap uchun: sabab nomi"),
    ("Kelgan sana", "created_at", False, "2025-03-15"),
]
FIXED_TITLES = {c[0].lower(): c[1] for c in COLUMNS}


def template_bytes() -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Lidlar"
    fields = list(CustomField.objects.filter(is_active=True).order_by("order", "id"))
    titles = [c[0] for c in COLUMNS] + [f.name for f in fields]
    ws.append(titles)
    for i, cell in enumerate(ws[1]):
        required = i < len(COLUMNS) and COLUMNS[i][2]
        cell.font = Font(bold=True, color="FFFFFF" if required else "000000")
        cell.fill = PatternFill("solid", fgColor="2F80ED" if required else "D9E2EC")
    ws.append(["+998901234567", "Aziz", None, None, None, None, None, None, "2025-03-15"])
    for i, title in enumerate(titles, start=1):
        ws.column_dimensions[ws.cell(1, i).column_letter].width = max(14, len(title) + 4)
    help_ws = wb.create_sheet("Yo'riqnoma")
    help_ws.append(["Ustun", "Majburiy", "Izoh"])
    for title, _, required, hint in COLUMNS:
        help_ws.append([title, "ha" if required else "yo'q", hint])
    for f in fields:
        hint = f"{f.get_field_type_display()}"
        if f.options:
            hint += ": " + ", ".join(str(o) for o in f.options)
        help_ws.append([f.name, "yo'q", hint])
    help_ws.append([])
    help_ws.append(["Bazada bor raqamlar yuklanmaydi (o'tkazib yuboriladi). Bitta xato bo'lsa hech narsa saqlanmaydi."])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _read(file) -> list[tuple[int, dict]]:
    try:
        wb = load_workbook(file, read_only=True, data_only=True)
    except Exception:  # noqa: BLE001 — openpyxl turli xatolar beradi
        raise ValueError("Fayl .xlsx formatida emas yoki buzilgan.") from None
    rows = wb.worksheets[0].iter_rows(values_only=True)
    header = next(rows, None)
    if not header:
        raise ValueError("Fayl bo'sh.")
    fields = {}
    for f in CustomField.objects.filter(is_active=True):
        fields[f.name.strip().lower()] = f.code
        fields[f.code.lower()] = f.code
    keys = []
    for h in header:
        title = str(h or "").strip().lower()
        if title in FIXED_TITLES:
            keys.append(FIXED_TITLES[title])
        elif title in fields:
            keys.append("cf:" + fields[title])
        else:
            keys.append(None)
    if "phone" not in keys:
        raise ValueError("'Telefon' ustuni yo'q. Namuna faylni yuklab oling.")
    out = []
    for line, values in enumerate(rows, start=2):  # 1-qator — sarlavha
        if values is None or all(v in (None, "") for v in values):
            continue
        out.append((line, {k: v for k, v in zip(keys, values) if k and v not in (None, "")}))
        if len(out) > MAX_ROWS:
            raise ValueError(f"Bir faylda ko'pi bilan {MAX_ROWS} qator. Faylni bo'ling.")
    return out


def _text(value) -> str:
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value).strip()


def _phone(value, title: str) -> str:
    try:
        return clean_phone(_text(value))
    except ValidationError:
        raise ValueError(f"{title}: raqam noto'g'ri ({_text(value)})") from None


def _date(value) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(_text(value)[:10])
    except ValueError:
        raise ValueError("Kelgan sana: YYYY-MM-DD ko'rinishida") from None


class _Lookups:
    """Ro'yxatlar bir marta o'qiladi (ming qatorlik faylda har qatorga so'rov ketmasin)."""

    def __init__(self, pipeline):
        self.pipeline = pipeline
        self.first = first_stage(pipeline)
        self.stages = {s.name.strip().lower(): s for s in pipeline.stages.filter(is_active=True)}
        refs = ReferenceItem.objects.filter(is_active=True)
        self.sources = {r.name.strip().lower(): r for r in refs if r.kind == ReferenceKind.SOURCE}
        self.reasons = {r.name.strip().lower(): r for r in refs if r.kind in LOSS_REASON_KINDS}
        self.operators = {}
        for u in User.objects.filter(is_active=True, role=Role.OPERATOR):
            self.operators[u.username.lower()] = u
            if u.get_full_name():
                self.operators.setdefault(u.get_full_name().strip().lower(), u)

    def get(self, table: dict, value, title: str):
        item = table.get(_text(value).lower())
        if item is None:
            raise ValueError(f"{title}: '{_text(value)}' topilmadi")
        return item


def _parse(raw: dict, lk: _Lookups) -> dict:
    row = {"phone": _phone(raw["phone"], "Telefon")} if "phone" in raw else None
    if row is None:
        raise ValueError("Telefon: majburiy")
    row["name"] = _text(raw.get("name", ""))[:200]
    row["campaign"] = _text(raw.get("campaign", ""))[:200]
    if "phone2" in raw:
        row["phone2"] = _phone(raw["phone2"], "Qo'shimcha telefon")
    row["source"] = lk.get(lk.sources, raw["source"], "Manba") if "source" in raw else None
    row["responsible"] = lk.get(lk.operators, raw["responsible"], "Mas'ul operator") if "responsible" in raw else None
    row["stage"] = lk.get(lk.stages, raw["stage"], "Etap") if "stage" in raw else lk.first
    row["loss_reason"] = None
    if "loss_reason" in raw:
        if row["stage"].kind != StageKind.LOST:
            raise ValueError("Yo'qotish sababi faqat yopilgan (yo'qotilgan) etap uchun")
        row["loss_reason"] = lk.get(lk.reasons, raw["loss_reason"], "Yo'qotish sababi")
    row["created_at"] = _date(raw["created_at"]) if "created_at" in raw else None
    if row["created_at"] and row["created_at"] > timezone.localdate():
        raise ValueError("Kelgan sana kelajakda bo'lmasin")
    custom = {k[3:]: (_text(v) if isinstance(v, str) else v) for k, v in raw.items() if k.startswith("cf:")}
    for k, v in custom.items():
        if isinstance(v, (datetime, date)):
            custom[k] = (v.date() if isinstance(v, datetime) else v).isoformat()
    try:
        row["custom_data"] = validate_custom_data(custom, role=Role.ROP) if custom else {}
    except ValidationError as exc:
        detail = exc.detail.get("custom_data", exc.detail) if isinstance(exc.detail, dict) else exc.detail
        raise ValueError(f"Qo'shimcha maydon: {detail}") from None
    return row


class _Rollback(Exception):
    pass


def import_leads(file, by: User, *, dry_run: bool = False, pipeline=None) -> dict:
    """Lidlar `pipeline` ga tushadi (berilmasa — birinchi faol voronka), etap nomlari ham shundan qidiriladi.
    Natija: {"created", "skipped": [{"row", "phone", "reason"}], "errors": [{"row", "error"}],
    "total_rows", "dry_run"}."""
    raw_rows = _read(file)
    lk = _Lookups(pipeline or default_pipeline())
    parsed, errors = [], []
    for line, raw in raw_rows:
        try:
            parsed.append((line, _parse(raw, lk)))
        except ValueError as exc:
            errors.append({"row": line, "error": str(exc)})

    result = {"created": 0, "skipped": [], "errors": errors, "dry_run": dry_run, "total_rows": len(raw_rows)}
    phones = {p for _, r in parsed for p in (r["phone"], r.get("phone2")) if p}
    in_db = set(ContactPhone.objects.filter(phone__in=phones).values_list("phone", flat=True))
    seen: dict[str, int] = {}
    to_create = []
    for line, row in parsed:
        own = [p for p in (row["phone"], row.get("phone2")) if p]
        if any(p in in_db for p in own):
            result["skipped"].append({"row": line, "phone": row["phone"], "reason": "Bazada bor"})
        elif any(p in seen for p in own):
            first = next(seen[p] for p in own if p in seen)
            result["skipped"].append({"row": line, "phone": row["phone"], "reason": f"Faylda takror ({first}-qator)"})
        else:
            for p in own:
                seen[p] = line
            to_create.append(row)
    if errors:
        return result
    try:
        with transaction.atomic():
            for row in to_create:
                _create(row, lk, by)
            result["created"] = len(to_create)
            if dry_run:
                raise _Rollback
    except _Rollback:
        pass
    return result


def _create(row: dict, lk: _Lookups, by: User) -> Lead:
    now = timezone.now()
    created = (timezone.make_aware(datetime.combine(row["created_at"], time(10)))
               if row["created_at"] else now)
    stage = row["stage"]
    contact = Contact.objects.create(full_name=row["name"], created_by=by)
    ContactPhone.objects.create(contact=contact, phone=row["phone"], is_primary=True)
    if row.get("phone2"):
        ContactPhone.objects.create(contact=contact, phone=row["phone2"])
    lead = Lead.objects.create(
        contact=contact, pipeline=lk.pipeline, stage=stage, responsible=row["responsible"],
        source=row["source"], campaign=row["campaign"], custom_data=row["custom_data"], created_by=by,
        loss_reason=row["loss_reason"], closed_at=now if stage.kind != StageKind.OPEN else None,
    )
    # Tarixiy sana: hisobotlarda lid o'z davriga tushsin (auto_now_add'ni chetlab o'tamiz)
    Lead.objects.filter(pk=lead.pk).update(created_at=created, stage_changed_at=created if stage == lk.first else now)
    StageHistory.objects.create(lead=lead, to_stage=stage, changed_by=by, note="Excel'dan import")
    LeadEvent.objects.create(lead=lead, kind=EventKind.LEAD_CREATED, actor=by,
                             data={"source": _ref(row["source"]), "campaign": row["campaign"], "import": True,
                                   "responsible": _user_ref(row["responsible"])})
    return lead
