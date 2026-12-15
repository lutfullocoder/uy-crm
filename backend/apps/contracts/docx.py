"""Word shablonni to'ldirish — tashqi kutubxonasiz.

Word bitta {{belgi}} ni bir nechta bo'lakka (run) bo'lib yuborishi mumkin, shuning uchun har abzats (<w:p>)
matni yig'ilib almashtiriladi va natija abzatsning birinchi bo'lagiga yoziladi (shu bo'lak formati qoladi).
Belgisi yo'q abzatslarga tegilmaydi. Qiymatdagi yangi qator Word'da yangi qator (<w:br/>) bo'ladi.
"""
import io
import re
import zipfile
from xml.sax.saxutils import escape, unescape

PARAGRAPH = re.compile(r"<w:p[ >].*?</w:p>", re.S)
TEXT_RUN = re.compile(r"(<w:t(?: [^>]*)?>)(.*?)(</w:t>)", re.S)
PLACEHOLDER = re.compile(r"\{\{\s*([a-z0-9_]+)\s*\}\}")
PARTS = re.compile(r"word/(document|header\d*|footer\d*)\.xml")
MAX_TEMPLATE_BYTES = 10 * 1024 * 1024


class TemplateError(ValueError):
    pass


def _fill_paragraph(par: str, values: dict) -> str:
    runs = list(TEXT_RUN.finditer(par))
    if not runs:
        return par
    text = "".join(unescape(m.group(2)) for m in runs)
    if "{{" not in text:
        return par
    filled = PLACEHOLDER.sub(lambda m: str(values.get(m.group(1), m.group(0))), text)
    new_xml = escape(filled).replace("\n", '</w:t><w:br/><w:t xml:space="preserve">')
    out, pos = [], 0
    for i, m in enumerate(runs):
        out.append(par[pos:m.start()])
        content = new_xml if i == 0 else ""
        out.append(f'<w:t xml:space="preserve">{content}</w:t>')
        pos = m.end()
    out.append(par[pos:])
    return "".join(out)


def render(template_bytes: bytes, values: dict) -> bytes:
    if len(template_bytes) > MAX_TEMPLATE_BYTES:
        raise TemplateError("Shablon juda katta.")
    try:
        src = zipfile.ZipFile(io.BytesIO(template_bytes))
        names = src.namelist()
    except zipfile.BadZipFile as exc:
        raise TemplateError("Fayl .docx emas.") from exc
    if "word/document.xml" not in names:
        raise TemplateError("Fayl .docx emas (word/document.xml yo'q).")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as dst:
        for info in src.infolist():
            data = src.read(info.filename)
            if PARTS.fullmatch(info.filename):
                xml = data.decode("utf-8")
                xml = PARAGRAPH.sub(lambda m: _fill_paragraph(m.group(0), values), xml)
                data = xml.encode("utf-8")
            dst.writestr(info, data)
    return buf.getvalue()


def placeholders_in(template_bytes: bytes) -> set[str]:
    """Shablondagi belgilar (yuklanganda noma'lum belgini ogohlantirish uchun)."""
    found = set()
    with zipfile.ZipFile(io.BytesIO(template_bytes)) as z:
        for name in z.namelist():
            if PARTS.fullmatch(name):
                xml = z.read(name).decode("utf-8")
                for par in PARAGRAPH.findall(xml):
                    text = "".join(unescape(m.group(2)) for m in TEXT_RUN.finditer(par))
                    found.update(PLACEHOLDER.findall(text))
    return found


# ---------- sukut bo'yicha shablon (ROP o'zinikini yuklamaguncha) ----------

_CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml"
 ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"""
_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Target="word/document.xml"
 Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"/>
</Relationships>"""

DEFAULT_LINES = [
    ("b", "OLDI-SOTDI SHARTNOMASI № {{contract_number}}"),
    ("", "Sana: {{contract_date}}"),
    ("", ""),
    ("b", "Xaridor"),
    ("", "F.I.Sh.: {{client_name}}"),
    ("", "Pasport: {{client_passport}}, {{client_passport_issued}}"),
    ("", "Tug'ilgan sana: {{client_birth_date}}"),
    ("", "Manzil: {{client_address}}. Telefon: {{client_phone}}"),
    ("", ""),
    ("obj", ""),
    ("b", "Narx va to'lov tartibi"),
    ("", "Shartnoma summasi: {{price}} {{currency}} (chegirma {{discount_percent}}%)"),
    ("", "Boshlang'ich to'lov: {{down_payment}} {{currency}}"),
    ("", "Qolgan summa {{months}} oy davomida, oyiga {{monthly_payment}} {{currency}} dan to'lanadi."),
    ("", ""),
    ("b", "To'lov grafigi"),
    ("", "{{schedule}}"),
    ("", ""),
    ("", "Sotuvchi: ____________________        Xaridor: ____________________"),
]


APARTMENT_LINES = [
    ("b", "Obyekt"),
    ("", "{{project}}, {{building}}, {{entrance}}-podyezd, {{floor}}-qavat, {{apartment_number}}-xonadon"),
    ("", "Xonalar: {{rooms}}. Maydon: {{area}} m². 1 m² narxi: {{price_per_m2}} {{currency}}"),
    ("", ""),
]
PRODUCT_LINES = [
    ("b", "Mahsulot / xizmat"),
    ("", "{{product}}. Prays narxi: {{list_price}} {{currency}}"),
    ("", ""),
]


def default_template(with_apartment: bool = True) -> bytes:
    """Shablon yuklanmagan bo'lsa ishlatiladi: kvartira sotuvida «Obyekt», mahsulot sotuvida «Mahsulot» bloki."""
    lines = []
    for style, text in DEFAULT_LINES:
        lines += (APARTMENT_LINES if with_apartment else PRODUCT_LINES) if style == "obj" else [(style, text)]
    body = []
    for style, text in lines:
        rpr = "<w:rPr><w:b/></w:rPr>" if style == "b" else ""
        body.append(f'<w:p><w:r>{rpr}<w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>')
    document = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
                + "".join(body) + "<w:sectPr/></w:body></w:document>")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", _CONTENT_TYPES)
        z.writestr("_rels/.rels", _RELS)
        z.writestr("word/document.xml", document)
    return buf.getvalue()
