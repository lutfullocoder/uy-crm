"""Hisobotni Excel (.xlsx) yoki PDF fayliga aylantirish. Har hisobot bir nechta jadvalga (varaqqa) bo'linadi.
Pul `{valyuta: summa}` ustunlari valyuta bo'yicha alohida ustunlarga yoyiladi: "Tushum (USD)", "Tushum (UZS)"."""
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from io import BytesIO
from pathlib import Path

from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

from .models import ReportKind


@dataclass
class Table:
    title: str
    headers: list[str]
    rows: list[list] = field(default_factory=list)


@dataclass
class Col:
    """Ustun: `key` — qatordagi kalit; `money=True` bo'lsa qiymat {valyuta: summa} va har valyuta alohida ustun."""

    key: str
    label: str
    money: bool = False


def _num(value):
    if isinstance(value, str):
        try:
            return Decimal(value)
        except InvalidOperation:
            return value
    return value


def build_table(title: str, cols: list[Col], items: list[dict]) -> Table:
    currencies = {c.key: sorted({cur for it in items for cur in (it.get(c.key) or {})}) for c in cols if c.money}
    headers: list[str] = []
    for c in cols:
        if c.money:
            headers += [f"{c.label} ({cur})" for cur in currencies[c.key]]
        else:
            headers.append(c.label)
    rows = []
    for it in items:
        row = []
        for c in cols:
            if c.money:
                money = it.get(c.key) or {}
                row += [_num(money[cur]) if cur in money else None for cur in currencies[c.key]]
            else:
                row.append(_num(it.get(c.key)))
        rows.append(row)
    return Table(title, headers, rows)


MARKETING_COLS = [Col("leads", "Lidlar"), Col("qualified", "Sifatli"), Col("unqualified", "Sifatsiz"),
                  Col("meetings", "Uchrashuvga kelgan"), Col("sales", "Sotuvlar"), Col("conversion", "Konversiya %"),
                  Col("revenue", "Sotuv summasi", money=True), Col("spend", "Xarajat", money=True),
                  Col("cost_per_lead", "Lid narxi", money=True),
                  Col("cost_per_qualified", "Sifatli lid narxi", money=True),
                  Col("cost_per_meeting", "Uchrashuv narxi", money=True),
                  Col("cost_per_sale", "Sotuv narxi", money=True)]


def marketing_tables(data: dict) -> list[Table]:
    head = [Col("source", "Manba")] + ([Col("campaign", "Kampaniya")] if data["group_by"] == "campaign" else [])
    total = {"source": "Jami", "campaign": "", **data["total"]}
    return [build_table("Marketing", head + MARKETING_COLS, data["rows"] + [total])]


def portrait_tables(data: dict) -> list[Table]:
    tables = [build_table("Manba", [Col("label", "Manba"), Col("count", "Soni")], data["by_source"])]
    choice_rows, number_rows = [], []
    for f in data["fields"]:
        if f["stats"] is not None or f["field_type"] == "number":
            number_rows.append({"name": f["name"], "filled": f["filled"], **(f["stats"] or {})})
        else:
            choice_rows += [{"name": f["name"], **v} for v in f["values"]]
            choice_rows.append({"name": f["name"], "label": "Ko'rsatilmagan", "count": f["empty"]})
    tables.append(build_table("Maydonlar", [Col("name", "Maydon"), Col("label", "Qiymat"), Col("count", "Soni")],
                              choice_rows))
    tables.append(build_table("Sonli maydonlar", [Col("name", "Maydon"), Col("filled", "To'ldirilgan"),
                                                  Col("min", "Eng kam"), Col("avg", "O'rtacha"),
                                                  Col("median", "Mediana"), Col("max", "Eng ko'p")], number_rows))
    if data["apartments"]:
        apt = data["apartments"]
        tables.append(build_table("Kvartiralar", [Col("label", "Xonalar"), Col("count", "Sotuvlar")],
                                  apt["by_rooms"]))
        tables.append(build_table("O'rtacha", [Col("sales", "Sotuvlar"), Col("avg_area", "O'rtacha maydon m²"),
                                               Col("avg_price", "O'rtacha narx", money=True)], [apt]))
    return tables


def losses_tables(data: dict) -> list[Table]:
    return [
        build_table("Sabablar", [Col("reason", "Sabab"), Col("count", "Soni")], data["by_reason"]),
        build_table("Etaplar", [Col("stage", "Qaysi etapdan"), Col("count", "Soni")], data["by_stage"]),
        build_table("Sabab x etap", [Col("stage", "Etap"), Col("reason", "Sabab"), Col("count", "Soni")],
                    data["matrix"]),
        build_table("Xodimlar", [Col("name", "Xodim"), Col("count", "Soni")], data["by_user"]),
        build_table("Manbalar", [Col("source", "Manba"), Col("count", "Soni")], data["by_source"]),
    ]


def _method_label(method: str) -> str:
    from apps.contracts.models import PaymentMethod

    return PaymentMethod(method).label if method in PaymentMethod.values else method


def finance_tables(data: dict) -> list[Table]:
    s = data["summary"]
    summary = build_table("Umumiy", [Col("contracts_signed", "Imzolangan shartnomalar"),
                                     Col("received", "Tushum", money=True), Col("expected", "Kutilgan", money=True),
                                     Col("overdue", "Muddati o'tgan qarz", money=True),
                                     Col("debtors", "Qarzdor shartnomalar"),
                                     Col("pending_approval", "Tasdiq kutayotgan to'lovlar")], [s])
    aging = build_table("Qarz yoshi", [Col("bucket", "Kechikish (kun)"), Col("amount", "Qarz", money=True)],
                        [{"bucket": k, "amount": v} for k, v in data["aging"].items()])
    return [
        summary,
        build_table("Oylar", [Col("month", "Oy"), Col("currency", "Valyuta"), Col("amount", "Tushum")],
                    data["received_by_month"]),
        build_table("To'lov usuli", [Col("method", "Usul"), Col("currency", "Valyuta"), Col("amount", "Tushum")],
                    [{**r, "method": _method_label(r["method"])} for r in data["received_by_method"]]),
        aging,
        build_table("Qarzdorlar", [Col("number", "Shartnoma"), Col("client", "Mijoz"),
                                   Col("office_manager", "Ofis menejeri"), Col("currency", "Valyuta"),
                                   Col("overdue_amount", "Muddati o'tgan qarz"), Col("overdue_items", "To'lovlar soni"),
                                   Col("oldest_due", "Eng eski muddat"), Col("days_overdue", "Kechikish (kun)")],
                    data["debtors"]),
    ]


def kpi_tables(data: list[dict]) -> list[Table]:
    return [build_table("KPI", [
        Col("name", "Xodim"), Col("role", "Rol"), Col("leads", "Lidlar"), Col("calls_outbound", "Chiquvchi"),
        Col("calls_answered", "Gaplashilgan"), Col("talk_minutes", "Daqiqa"), Col("meetings", "Uchrashuvlar"),
        Col("plan_meetings", "Uchrashuv rejasi"), Col("meetings_pct", "Uchrashuv %"), Col("bookings", "Bronlar"),
        Col("sales", "Sotuvlar"), Col("plan_sales", "Sotuv rejasi"), Col("plan_pct", "Sotuv %"),
        Col("revenue", "Summa", money=True), Col("plan_revenue", "Summa rejasi"),
        Col("plan_currency", "Reja valyutasi"),
        Col("revenue_pct", "Summa %"), Col("conversion", "Konversiya %"), Col("overdue_tasks", "Kechikkan vazifalar"),
    ], data)]


def forecast_tables(data: dict) -> list[Table]:
    total = {"name": "Jami", "amount": data["total_amount"], "expected": data["total_expected"]}
    if data["pipelines"]:
        total.update({k: sum(p[k] for p in data["pipelines"]) for k in ("leads", "leads_with_amount")})
        return [build_table("Prognoz", [
            Col("name", "Voronka"), Col("leads", "Ochiq lidlar"), Col("leads_with_amount", "Summasi bor"),
            Col("amount", "Summa", money=True), Col("expected", "Kutilgan sotuv", money=True),
        ], data["pipelines"] + [total])]
    return [build_table("Prognoz", [
        Col("name", "Etap"), Col("leads", "Ochiq lidlar"), Col("leads_with_amount", "Summasi bor"),
        Col("amount", "Summa", money=True), Col("sample", "Tarixdagi lidlar"), Col("won", "Sotuvga yetgan"),
        Col("probability", "Ehtimol %"), Col("expected", "Kutilgan sotuv", money=True),
    ], data["stages"] + [total])]


TABLES = {
    ReportKind.MARKETING: marketing_tables,
    ReportKind.PORTRAIT: portrait_tables,
    ReportKind.LOSSES: losses_tables,
    ReportKind.FINANCE: finance_tables,
    ReportKind.KPI: kpi_tables,
    ReportKind.FORECAST: forecast_tables,
}


def to_xlsx(kind: str, data, info: list[tuple[str, str]]) -> bytes:
    """`info` — birinchi varaqqa yoziladigan ma'lumot: hisobot nomi, davr, filtrlar, kim yuklab oldi."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Ma'lumot"
    bold = Font(bold=True)
    rows = [("Hisobot", ReportKind(kind).label), *info,
            ("Yaratilgan", timezone.localtime().strftime("%d.%m.%Y %H:%M"))]
    for label, value in rows:
        ws.append([label, value])
        ws.cell(ws.max_row, 1).font = bold
    ws.column_dimensions["A"].width = 18
    ws.column_dimensions["B"].width = 40

    for table in TABLES[kind](data):
        sheet = wb.create_sheet(table.title[:31])
        sheet.append(table.headers)
        for cell in sheet[1]:
            cell.font = bold
        for row in table.rows:
            sheet.append(row)
        sheet.freeze_panes = "A2"
        for i, header in enumerate(table.headers, start=1):
            width = max([len(str(header))] + [len(str(r[i - 1])) for r in table.rows if r[i - 1] is not None])
            sheet.column_dimensions[get_column_letter(i)].width = min(max(width + 2, 10), 50)
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


# ---------- PDF ----------

FONT_DIR = Path(__file__).resolve().parent / "fonts"
_fonts_registered = False


def _register_fonts() -> None:
    """DejaVu Sans — lotin va kirill harflari (mijoz ismlari) uchun. Standart PDF shriftlarida kirill yo'q."""
    global _fonts_registered
    if _fonts_registered:
        return
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    pdfmetrics.registerFont(TTFont("DejaVu", FONT_DIR / "DejaVuSans.ttf"))
    pdfmetrics.registerFont(TTFont("DejaVu-Bold", FONT_DIR / "DejaVuSans-Bold.ttf"))
    _fonts_registered = True


def _pdf_text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, Decimal):
        # 1234567.50 -> "1 234 567.50" (o'qishga qulay; Excel'da esa son bo'lib qoladi)
        return f"{value:,.2f}".replace(",", " ").removesuffix(".00")
    return str(value)


def to_pdf(kind: str, data, info: list[tuple[str, str]]) -> bytes:
    """Hisobotni A4 (yotiq) PDF ga: sarlavha, filtrlar, keyin har jadval. Keng jadvalda ustunlar matn uzunligiga
    qarab bo'linadi va katakdagi matn qatorga o'raladi."""
    from xml.sax.saxutils import escape

    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
    from reportlab.platypus import Table as PdfTable
    from reportlab.platypus import TableStyle

    _register_fonts()
    title_style = ParagraphStyle("t", fontName="DejaVu-Bold", fontSize=14, leading=18, spaceAfter=4)
    h_style = ParagraphStyle("h", fontName="DejaVu-Bold", fontSize=11, leading=14, spaceBefore=10, spaceAfter=4)
    info_style = ParagraphStyle("i", fontName="DejaVu", fontSize=8, leading=11, textColor=colors.HexColor("#5B6B7C"))
    cell = ParagraphStyle("c", fontName="DejaVu", fontSize=7.5, leading=9.5)
    cell_num = ParagraphStyle("cn", parent=cell, alignment=2)
    head = ParagraphStyle("hd", parent=cell, fontName="DejaVu-Bold")
    head_num = ParagraphStyle("hdn", parent=head, alignment=2)

    buf = BytesIO()
    page = landscape(A4)
    margin = 12 * mm
    doc = SimpleDocTemplate(buf, pagesize=page, leftMargin=margin, rightMargin=margin, topMargin=margin,
                            bottomMargin=margin, title=f"{ReportKind(kind).label} hisoboti", author="Uy CRM")
    width = page[0] - 2 * margin
    story = [Paragraph(escape(f"{ReportKind(kind).label} hisoboti"), title_style)]
    generated = ("Yaratilgan", timezone.localtime().strftime("%d.%m.%Y %H:%M"))
    story.append(Paragraph(" · ".join(escape(f"{k}: {v}") for k, v in [*info, generated]), info_style))

    for table in TABLES[kind](data):
        story.append(Paragraph(escape(table.title), h_style))
        if not table.rows:
            story.append(Paragraph("Ma'lumot yo'q", info_style))
            continue
        numeric = [all(isinstance(r[i], (int, float, Decimal)) or r[i] is None for r in table.rows)
                   for i in range(len(table.headers))]
        texts = [[_pdf_text(v) for v in r] for r in table.rows]
        # Ustun kengligi (belgi soni): sarlavhaning eng uzun so'zi va son butun sig'sin, matn 30 belgidan o'raladi.
        need = [max([round(max(len(w) for w in h.split()) * 1.15) + 1, min(len(h), 14)]
                    + [len(t[i]) if numeric[i] else min(len(t[i]), 30) for t in texts]) + 2
                for i, h in enumerate(table.headers)]
        size = 7.5 if sum(need) * 4.4 <= width else max(5.5, 7.5 * width / (sum(need) * 4.4))
        char = size * 0.6
        col_widths = [n * char + 8 for n in need]  # +8 — katak chekinishi (chap va o'ng 4pt)
        if sum(col_widths) > width:  # eng kichik shriftda ham sig'masa — proporsional
            col_widths = [w * width / sum(col_widths) for w in col_widths]
        styles = {key: ParagraphStyle(f"{key}{size}", parent=base, fontSize=size, leading=size * 1.3)
                  for key, base in (("c", cell), ("cn", cell_num), ("h", head), ("hn", head_num))}
        rows = [[Paragraph(escape(h), styles["hn" if numeric[i] else "h"]) for i, h in enumerate(table.headers)]]
        rows += [[Paragraph(escape(v), styles["cn" if numeric[i] else "c"]) for i, v in enumerate(t)] for t in texts]
        t = PdfTable(rows, colWidths=col_widths, repeatRows=1, hAlign="LEFT")
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EEF2F6")),
            ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.HexColor("#DDE3EA")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ]))
        story += [t, Spacer(1, 2 * mm)]

    def footer(canvas, document):
        canvas.saveState()
        canvas.setFont("DejaVu", 7)
        canvas.setFillColor(colors.HexColor("#5B6B7C"))
        canvas.drawRightString(page[0] - margin, 6 * mm, f"{document.page}-bet")
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buf.getvalue()


FORMATS = {
    "xlsx": (to_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    "pdf": (to_pdf, "application/pdf"),
}
