"""Soha shablonlari (B8, docs/UNIVERSAL.md): etaplar, maydonlar, ro'yxatlar, vazifa turlari, teglar va modullar.

Shablon qo'llanganda (`services.apply_preset`):
- shablondagi narsalar yaratiladi yoki yoqiladi;
- **boshqa shablonlarda bor, bu shablonda yo'q** narsalar nofaol qilinadi (o'chirilmaydi);
- ROP o'zi qo'shgan maydon, etap va ro'yxatlarga tegilmaydi.

Etaplar `slot` (vazifasi) bo'yicha mos keladi: "Uchrashuv belgilandi" (uy) va "Sinov darsi belgilandi" (kurs) —
bitta slot, shablon almashganda etap qayta nomlanadi, undagi lidlar va tarix joyida qoladi. Shablonda bo'lmagan
slot etapi arxivlanadi, lidlari `fallback` slotiga o'tadi.
"""
from dataclasses import dataclass, field

from .models import CardSection, FieldType, ReferenceKind, StageKind
from .models import StageRequirement as R

OP, OFFICE = CardSection.OPERATOR, CardSection.OFFICE


@dataclass(frozen=True)
class StageDef:
    slot: str
    name: str
    color: str
    kind: str = StageKind.OPEN
    requirements: tuple = ()
    fields: tuple = ()
    instruction: str = ""


@dataclass(frozen=True)
class FieldDef:
    code: str
    name: str
    field_type: str
    section: str
    group: str
    options: tuple = ()


@dataclass(frozen=True)
class Preset:
    key: str
    title: str
    realty_enabled: bool
    stages: tuple
    fields: tuple
    references: dict = field(default_factory=dict)
    task_types: tuple = ()
    tags: tuple = ()
    # Shablonda yo'q slot etapidagi lidlar qayerga o'tadi: {eski_slot: yangi_slot}
    fallback: dict = field(default_factory=dict)


COMMON_HEAD = (
    StageDef("new", "Yangi lid", "#2F80ED", instruction="5 daqiqa ichida qo'ng'iroq qiling."),
    StageDef("no_answer", "Ko'tarmadi", "#9AA5B1", requirements=(R.TASK,),
             instruction="Qayta qo'ng'iroq uchun vazifa qo'ying."),
    StageDef("contacted", "Aloqa o'rnatildi", "#27AE60", requirements=(R.QUALITY,),
             instruction="Kartochkani to'ldiring."),
    StageDef("later", "Keyinroq aloqa", "#F2B233", requirements=(R.TASK, R.NOTE),
             instruction="Mijoz aytgan vaqtga vazifa qo'ying."),
)
COMMON_TAIL = (
    StageDef("lost_nobuy", "Sotib olmadi", "#E5484D", StageKind.LOST, (R.LOSS_REASON, R.NOTE)),
    StageDef("lost_refuse", "Rad etdi", "#E5484D", StageKind.LOST, (R.LOSS_REASON, R.NOTE)),
    StageDef("lost_unqualified", "Sifatsiz", "#6B7785", StageKind.LOST, (R.LOSS_REASON,)),
)

REALTY = Preset(
    key="uy",
    title="Ko'chmas mulk (uy sotish)",
    realty_enabled=True,
    stages=COMMON_HEAD + (
        StageDef("meeting", "Uchrashuv belgilandi", "#8E6CF0", requirements=(R.MEETING,),
                 instruction="Mijoz ofis menejeriga o'tadi."),
        StageDef("visit", "Ofisga keldi", "#00A3BF", instruction="Ofis kartochkasini to'ldiring."),
        StageDef("booking", "Bron qildi", "#FFC861", requirements=(R.BOOKING,),
                 instruction="Shaxmatkadan kvartira tanlab bron qiling."),
        StageDef("waiting", "Kutilmoqda", "#F2994A", requirements=(R.TASK,), fields=("waiting_for",),
                 instruction="To'lov kuniga vazifa qo'ying."),
        StageDef("won", "Sotib oldi", "#27AE60", StageKind.WON, (R.SALE,), ("buy_reason",),
                 "Sotuv shaxmatkada rasmiylashtiriladi."),
    ) + COMMON_TAIL,
    fields=(
        FieldDef("residence", "Yashash joyi", FieldType.TEXT, OP, "Mijoz"),
        FieldDef("budget_usd", "Budjet ($)", FieldType.NUMBER, OP, "Qidirayotgan uy"),
        FieldDef("area_m2", "Kvadrat (m²)", FieldType.NUMBER, OP, "Qidirayotgan uy"),
        FieldDef("rooms", "Xonalar soni", FieldType.SELECT, OP, "Qidirayotgan uy", ("1", "2", "3", "4", "5+")),
        FieldDef("floor", "Qavat", FieldType.TEXT, OP, "Qidirayotgan uy"),
        FieldDef("district", "Qaysi hudud", FieldType.TEXT, OP, "Qidirayotgan uy"),
        FieldDef("ad_name", "Reklama nomi", FieldType.TEXT, OP, "Manba"),
        FieldDef("age", "Yoshi", FieldType.NUMBER, OFFICE, "Mijoz haqida"),
        FieldDef("profession", "Kasbi", FieldType.TEXT, OFFICE, "Mijoz haqida"),
        FieldDef("family_size", "Oila a'zolari soni", FieldType.NUMBER, OFFICE, "Oila"),
        FieldDef("residents", "Uyda necha kishi yashaydi", FieldType.NUMBER, OFFICE, "Oila"),
        FieldDef("purpose", "Maqsad", FieldType.SELECT, OFFICE, "Maqsad",
                 ("Oila uchun yashashga", "Biznes (investitsiya)")),
        FieldDef("apartment", "Tanlangan kvartira", FieldType.TEXT, OFFICE, "Tanlangan variant"),
        FieldDef("deal_amount", "Summa", FieldType.NUMBER, OFFICE, "Natija"),
        FieldDef("booking_amount", "Bron summasi", FieldType.NUMBER, OFFICE, "Natija"),
        FieldDef("waiting_for", "Nimani kutyapti", FieldType.TEXT, OFFICE, "Natija"),
        FieldDef("buy_reason", "Nima uchun oldi", FieldType.TEXT, OFFICE, "Natija"),
    ),
    references={
        ReferenceKind.SOURCE: ("Instagram target", "Facebook target", "Sayt formasi", "Kiruvchi qo'ng'iroq",
                               "Ofisga o'zi keldi", "Tanish orqali"),
        ReferenceKind.OBJECTION: ("Qimmat", "Joylashuv to'g'ri kelmadi", "Topshirish muddati uzoq",
                                  "Planirovka yoqmadi"),
        ReferenceKind.REFUSE_REASON: ("Boshqa joydan oldi", "Fikridan qaytdi", "Pul yo'q"),
        ReferenceKind.UNQUALIFIED_REASON: ("Noto'g'ri raqam", "Spam", "Ijaraga qidiryapti", "Boshqa shahar"),
        ReferenceKind.BUY_REASON: ("Narx", "Joylashuv", "Bo'lib to'lash", "Planirovka"),
        ReferenceKind.NO_BUY_REASON: ("Qimmat", "Kredit chiqmadi", "Oila rozi bo'lmadi"),
        ReferenceKind.CANCEL_REASON: ("Mijoz fikridan qaytdi", "To'lov qilmadi"),
    },
    task_types=("Qo'ng'iroq", "Uchrashuv", "Obyektga olib borish", "Hujjat", "To'lov eslatmasi"),
    tags=(("Issiq", "#E5484D"), ("Investor", "#8E6CF0"), ("Qaytgan", "#F2B233")),
)

COURSE = Preset(
    key="kurs",
    title="O'quv markazi (kurs sotish)",
    realty_enabled=False,
    stages=COMMON_HEAD + (
        StageDef("meeting", "Sinov darsi belgilandi", "#8E6CF0", requirements=(R.MEETING,),
                 instruction="Sinov darsi yoki uchrashuv vaqtini belgilang."),
        StageDef("visit", "Sinov darsiga keldi", "#00A3BF", instruction="Taassurotini so'rang, kursni taklif qiling."),
        StageDef("waiting", "To'lov kutilmoqda", "#F2994A", requirements=(R.TASK,), fields=("waiting_for",),
                 instruction="To'lov kuniga vazifa qo'ying."),
        StageDef("won", "To'ladi", "#27AE60", StageKind.WON, (R.SALE,), ("buy_reason",),
                 "Sotuvni yozing: Sotuv → Mahsulot (kurs). Bo'lib to'lasa — shartnoma tuzing."),
    ) + COMMON_TAIL,
    fields=(
        FieldDef("residence", "Yashash joyi", FieldType.TEXT, OP, "Mijoz"),
        FieldDef("age", "Yoshi", FieldType.NUMBER, OP, "Mijoz"),
        FieldDef("interest_course", "Qiziqqan kurs", FieldType.TEXT, OP, "Qiziqish"),
        FieldDef("study_format", "Format", FieldType.SELECT, OP, "Qiziqish", ("Onlayn", "Oflayn")),
        FieldDef("level", "Darajasi", FieldType.SELECT, OP, "Qiziqish", ("Boshlang'ich", "O'rta", "Yuqori")),
        FieldDef("convenient_time", "Qulay vaqt", FieldType.TEXT, OP, "Qiziqish"),
        FieldDef("ad_name", "Reklama nomi", FieldType.TEXT, OP, "Manba"),
        FieldDef("goal", "Maqsad", FieldType.SELECT, OFFICE, "Maqsad",
                 ("Ish uchun", "O'qish uchun", "Chet elga chiqish", "Shaxsiy rivojlanish")),
        FieldDef("occupation", "Kasbi yoki o'qish joyi", FieldType.TEXT, OFFICE, "Mijoz haqida"),
        FieldDef("group_name", "Guruh", FieldType.TEXT, OFFICE, "Guruh"),
        FieldDef("group_start", "Guruh boshlanishi", FieldType.DATE, OFFICE, "Guruh"),
        FieldDef("waiting_for", "Nimani kutyapti", FieldType.TEXT, OFFICE, "Natija"),
        FieldDef("buy_reason", "Nima uchun oldi", FieldType.TEXT, OFFICE, "Natija"),
    ),
    references={
        ReferenceKind.SOURCE: ("Instagram target", "Facebook target", "Sayt formasi", "Kiruvchi qo'ng'iroq",
                               "Telegram", "Tanish orqali"),
        ReferenceKind.OBJECTION: ("Qimmat", "Vaqti to'g'ri kelmaydi", "Onlaynga ishonmaydi", "O'ylab ko'radi"),
        ReferenceKind.REFUSE_REASON: ("Boshqa kursga yozildi", "Fikridan qaytdi", "Pul yo'q"),
        ReferenceKind.UNQUALIFIED_REASON: ("Noto'g'ri raqam", "Spam", "Ish qidiryapti", "Boshqa shahar"),
        ReferenceKind.BUY_REASON: ("Narx", "O'qituvchi", "Bo'lib to'lash", "Sinov darsi yoqdi"),
        ReferenceKind.NO_BUY_REASON: ("Qimmat", "Vaqti yo'q", "Oilasi rozi bo'lmadi"),
        ReferenceKind.CANCEL_REASON: ("Mijoz fikridan qaytdi", "To'lov qilmadi", "Darsga kelmay qo'ydi"),
    },
    task_types=("Qo'ng'iroq", "Sinov darsi", "Uchrashuv", "To'lov eslatmasi", "Hujjat"),
    tags=(("Issiq", "#E5484D"), ("Qaytgan", "#F2B233"), ("Korporativ", "#8E6CF0")),
    fallback={"booking": "waiting"},
)

GENERAL = Preset(
    key="umumiy",
    title="Umumiy (xizmat yoki savdo)",
    realty_enabled=False,
    stages=COMMON_HEAD + (
        StageDef("meeting", "Uchrashuv belgilandi", "#8E6CF0", requirements=(R.MEETING,),
                 instruction="Uchrashuv yoki taqdimot vaqtini belgilang."),
        StageDef("visit", "Taklif yuborildi", "#00A3BF", requirements=(R.TASK,),
                 instruction="Taklifni yuboring va javob uchun vazifa qo'ying."),
        StageDef("waiting", "To'lov kutilmoqda", "#F2994A", requirements=(R.TASK,), fields=("waiting_for",),
                 instruction="To'lov kuniga vazifa qo'ying."),
        StageDef("won", "Sotildi", "#27AE60", StageKind.WON, (R.SALE,), ("buy_reason",),
                 "Sotuvni yozing: Sotuv → Mahsulot."),
    ) + COMMON_TAIL,
    fields=(
        FieldDef("residence", "Yashash joyi", FieldType.TEXT, OP, "Mijoz"),
        FieldDef("company", "Kompaniya", FieldType.TEXT, OP, "Mijoz"),
        FieldDef("need", "Ehtiyoji", FieldType.LONG_TEXT, OP, "Qiziqish"),
        FieldDef("budget", "Budjet", FieldType.MONEY, OP, "Qiziqish"),
        FieldDef("ad_name", "Reklama nomi", FieldType.TEXT, OP, "Manba"),
        FieldDef("waiting_for", "Nimani kutyapti", FieldType.TEXT, OFFICE, "Natija"),
        FieldDef("buy_reason", "Nima uchun oldi", FieldType.TEXT, OFFICE, "Natija"),
    ),
    references={
        ReferenceKind.SOURCE: ("Instagram target", "Facebook target", "Sayt formasi", "Kiruvchi qo'ng'iroq",
                               "Telegram", "Tanish orqali"),
        ReferenceKind.OBJECTION: ("Qimmat", "O'ylab ko'radi", "Raqobatchida arzon"),
        ReferenceKind.REFUSE_REASON: ("Boshqa joydan oldi", "Fikridan qaytdi", "Pul yo'q"),
        ReferenceKind.UNQUALIFIED_REASON: ("Noto'g'ri raqam", "Spam", "Boshqa shahar"),
        ReferenceKind.BUY_REASON: ("Narx", "Sifat", "Bo'lib to'lash", "Tavsiya"),
        ReferenceKind.NO_BUY_REASON: ("Qimmat", "Vaqti emas", "Rahbar rozi bo'lmadi"),
        ReferenceKind.CANCEL_REASON: ("Mijoz fikridan qaytdi", "To'lov qilmadi"),
    },
    task_types=("Qo'ng'iroq", "Uchrashuv", "Taklif yuborish", "To'lov eslatmasi", "Hujjat"),
    tags=(("Issiq", "#E5484D"), ("Qaytgan", "#F2B233"), ("Korporativ", "#8E6CF0")),
    fallback={"booking": "waiting"},
)

PRESETS: dict[str, Preset] = {p.key: p for p in (REALTY, COURSE, GENERAL)}
