"""Lidlar ro'yxatini Excel'ga eksport: lidlar sahifasidagi filtrlar bilan (faqat ROP)."""
from io import BytesIO

from django.db.models import QuerySet
from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

from apps.configurator.models import CustomField

STATES = {"new": "Yangi", "in_work": "Ishda", "stale": "Eski", "returned": "Qaytgan", "closed": "Yopilgan"}
QUALITY = {"qualified": "Sifatli", "unqualified": "Sifatsiz"}
# Bir faylga yoziladigan eng ko'p lid: undan ko'p bo'lsa filtrni toraytirish so'raladi.
MAX_ROWS = 20000


def _local(dt):
    return timezone.localtime(dt).strftime("%d.%m.%Y %H:%M") if dt else ""


def _cf_value(field: CustomField, value):
    if value in (None, "", []):
        return None
    if isinstance(value, list):
        return ", ".join(str(v) for v in value)
    if isinstance(value, bool):
        return "Ha" if value else "Yo'q"
    return value


def leads_xlsx(qs: QuerySet, fields: list[CustomField], info: list[tuple[str, str]]) -> bytes:
    """`qs` — annotate_state qilingan, filtrlangan lidlar; `fields` — eksport qiluvchiga ko'rinadigan maydonlar."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Lidlar"
    bold = Font(bold=True)
    headers = ["ID", "Mijoz", "Telefon", "Etap", "Holat", "Mas'ul", "Ofis menejeri", "Manba", "Kampaniya",
               "Summa", "Valyuta", "Sifat", "Yo'qotish sababi", "Teglar", "Keyingi vazifa", "Yaratilgan",
               "Oxirgi harakat", *[f.name for f in fields]]
    ws.append(headers)
    for cell in ws[1]:
        cell.font = bold
    for lead in qs:
        data = lead.custom_data or {}
        ws.append([
            lead.id,
            lead.contact.full_name,
            ", ".join(p.phone for p in lead.contact.phones.all()),
            lead.stage.name,
            STATES.get(getattr(lead, "state", ""), ""),
            lead.responsible.get_full_name() if lead.responsible else "",
            lead.office_manager.get_full_name() if lead.office_manager else "",
            lead.source.name if lead.source else "",
            lead.campaign,
            float(lead.amount) if lead.amount is not None else None,
            lead.currency if lead.amount is not None else "",
            QUALITY.get(lead.quality, ""),
            lead.loss_reason.name if lead.loss_reason else "",
            ", ".join(t.name for t in lead.tags.all()),
            _local(getattr(lead, "next_task_due", None)),
            _local(lead.created_at),
            _local(lead.last_activity_at),
            *[_cf_value(f, data.get(f.code)) for f in fields],
        ])
    ws.freeze_panes = "B2"
    for i, header in enumerate(headers, start=1):
        width = max([len(str(header))] + [len(str(c.value)) for c in ws[get_column_letter(i)][1:200] if c.value])
        ws.column_dimensions[get_column_letter(i)].width = min(max(width + 2, 8), 45)

    meta = wb.create_sheet("Ma'lumot")
    for label, value in [("Hisobot", "Lidlar ro'yxati"), *info,
                         ("Yaratilgan", timezone.localtime().strftime("%d.%m.%Y %H:%M"))]:
        meta.append([label, value])
        meta.cell(meta.max_row, 1).font = bold
    meta.column_dimensions["A"].width = 18
    meta.column_dimensions["B"].width = 60
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()
