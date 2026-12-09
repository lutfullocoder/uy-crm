"""Hisobotni Excel (.xlsx) fayliga aylantirish. Har hisobot bir nechta jadvalga (varaqqa) bo'linadi.
Pul `{valyuta: summa}` ustunlari valyuta bo'yicha alohida ustunlarga yoyiladi: "Tushum (USD)", "Tushum (UZS)"."""
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from io import BytesIO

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
                    data["received_by_method"]),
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
