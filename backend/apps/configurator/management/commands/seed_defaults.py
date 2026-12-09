"""TZ bo'yicha boshlang'ich sozlamalar. Qayta ishga tushirsa takrorlamaydi (get_or_create).
ROP keyin hammasini sozlamalardan o'zgartiradi."""
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import Role, User
from apps.configurator.models import (
    CardSection, CustomField, FieldType, Pipeline, ReferenceItem, ReferenceKind, Stage, StageKind,
    StageRequirement as R, Tag, TaskType,
)

OPERATOR_STAGES = [
    # nomi, rang, turi, shartlar, maydon kodlari, yo'riqnoma
    ("Yangi lid", "#2F80ED", StageKind.OPEN, [], [], "5 daqiqa ichida qo'ng'iroq qiling."),
    ("Ko'tarmadi", "#9AA5B1", StageKind.OPEN, [R.TASK], [], "Qayta qo'ng'iroq uchun vazifa qo'ying."),
    ("Aloqa o'rnatildi", "#27AE60", StageKind.OPEN, [R.QUALITY], [], "Kartochkani to'ldiring."),
    ("Keyinroq aloqa", "#F2B233", StageKind.OPEN, [R.TASK, R.NOTE], [], "Mijoz aytgan vaqtga vazifa qo'ying."),
    ("Uchrashuv belgilandi", "#8E6CF0", StageKind.OPEN, [R.MEETING], [], "Mijoz ofis menejeriga o'tadi."),
    ("Ofisga keldi", "#00A3BF", StageKind.OPEN, [], [], "Ofis kartochkasini to'ldiring."),
    ("Bron qildi", "#FFC861", StageKind.OPEN, [R.BOOKING], [], "Shaxmatkadan kvartira tanlab bron qiling."),
    ("Kutilmoqda", "#F2994A", StageKind.OPEN, [R.TASK], ["waiting_for"], "To'lov kuniga vazifa qo'ying."),
    ("Sotib oldi", "#27AE60", StageKind.WON, [R.SALE], ["buy_reason"], "Sotuv shaxmatkada rasmiylashtiriladi."),
    ("Sotib olmadi", "#E5484D", StageKind.LOST, [R.LOSS_REASON, R.NOTE], [], ""),
    ("Rad etdi", "#E5484D", StageKind.LOST, [R.LOSS_REASON, R.NOTE], [], ""),
    ("Sifatsiz", "#6B7785", StageKind.LOST, [R.LOSS_REASON], [], ""),
]

FIELDS = [
    # kod, nomi, turi, bo'lim, guruh, variantlar
    ("residence", "Yashash joyi", FieldType.TEXT, CardSection.OPERATOR, "Mijoz", []),
    ("budget_usd", "Budjet ($)", FieldType.NUMBER, CardSection.OPERATOR, "Qidirayotgan uy", []),
    ("area_m2", "Kvadrat (m²)", FieldType.NUMBER, CardSection.OPERATOR, "Qidirayotgan uy", []),
    ("rooms", "Xonalar soni", FieldType.SELECT, CardSection.OPERATOR, "Qidirayotgan uy", ["1", "2", "3", "4", "5+"]),
    ("floor", "Qavat", FieldType.TEXT, CardSection.OPERATOR, "Qidirayotgan uy", []),
    ("district", "Qaysi hudud", FieldType.TEXT, CardSection.OPERATOR, "Qidirayotgan uy", []),
    ("ad_name", "Reklama nomi", FieldType.TEXT, CardSection.OPERATOR, "Manba", []),
    ("age", "Yoshi", FieldType.NUMBER, CardSection.OFFICE, "Mijoz haqida", []),
    ("profession", "Kasbi", FieldType.TEXT, CardSection.OFFICE, "Mijoz haqida", []),
    ("family_size", "Oila a'zolari soni", FieldType.NUMBER, CardSection.OFFICE, "Oila", []),
    ("residents", "Uyda necha kishi yashaydi", FieldType.NUMBER, CardSection.OFFICE, "Oila", []),
    ("purpose", "Maqsad", FieldType.SELECT, CardSection.OFFICE, "Maqsad",
     ["Oila uchun yashashga", "Biznes (investitsiya)"]),
    ("apartment", "Tanlangan kvartira", FieldType.TEXT, CardSection.OFFICE, "Tanlangan variant", []),
    ("deal_amount", "Summa", FieldType.NUMBER, CardSection.OFFICE, "Natija", []),
    ("booking_amount", "Bron summasi", FieldType.NUMBER, CardSection.OFFICE, "Natija", []),
    ("waiting_for", "Nimani kutyapti", FieldType.TEXT, CardSection.OFFICE, "Natija", []),
    ("buy_reason", "Nima uchun oldi", FieldType.TEXT, CardSection.OFFICE, "Natija", []),
]

REFERENCES = {
    ReferenceKind.SOURCE: ["Instagram target", "Facebook target", "Sayt formasi", "Kiruvchi qo'ng'iroq",
                           "Ofisga o'zi keldi", "Tanish orqali"],
    ReferenceKind.OBJECTION: ["Qimmat", "Joylashuv to'g'ri kelmadi", "Topshirish muddati uzoq", "Planirovka yoqmadi"],
    ReferenceKind.REFUSE_REASON: ["Boshqa joydan oldi", "Fikridan qaytdi", "Pul yo'q"],
    ReferenceKind.UNQUALIFIED_REASON: ["Noto'g'ri raqam", "Spam", "Ijaraga qidiryapti", "Boshqa shahar"],
    ReferenceKind.BUY_REASON: ["Narx", "Joylashuv", "Bo'lib to'lash", "Planirovka"],
    ReferenceKind.NO_BUY_REASON: ["Qimmat", "Kredit chiqmadi", "Oila rozi bo'lmadi"],
    ReferenceKind.CANCEL_REASON: ["Mijoz fikridan qaytdi", "To'lov qilmadi"],
}

TASK_TYPES = ["Qo'ng'iroq", "Uchrashuv", "Obyektga olib borish", "Hujjat", "To'lov eslatmasi"]
TAGS = [("Issiq", "#E5484D"), ("Investor", "#8E6CF0"), ("Qaytgan", "#F2B233")]


class Command(BaseCommand):
    help = "TZ bo'yicha boshlang'ich voronka, maydonlar va ro'yxatlarni yaratadi. --demo: test xodimlar."

    def add_arguments(self, parser):
        parser.add_argument("--demo", action="store_true", help="rop/operator/ofis test xodimlarini yaratadi")

    @transaction.atomic
    def handle(self, *args, **opts):
        fields = {}
        for order, (code, name, ftype, section, group, options) in enumerate(FIELDS):
            fields[code], _ = CustomField.objects.get_or_create(
                code=code, defaults=dict(name=name, field_type=ftype, section=section, group=group,
                                         options=options, order=order))

        pipeline, _ = Pipeline.objects.get_or_create(name="Sotuv bo'limi", defaults={"order": 0})
        for order, (name, color, kind, reqs, field_codes, instruction) in enumerate(OPERATOR_STAGES):
            stage, created = Stage.objects.get_or_create(
                pipeline=pipeline, name=name,
                defaults=dict(color=color, kind=kind, requirements=list(reqs), instruction=instruction, order=order))
            if created and field_codes:
                stage.required_fields.set([fields[c] for c in field_codes])

        for kind, names in REFERENCES.items():
            for order, name in enumerate(names):
                ReferenceItem.objects.get_or_create(kind=kind, name=name, defaults={"order": order})
        for order, name in enumerate(TASK_TYPES):
            TaskType.objects.get_or_create(name=name, defaults={"order": order})
        for order, (name, color) in enumerate(TAGS):
            Tag.objects.get_or_create(name=name, defaults={"color": color, "order": order})

        if opts["demo"]:
            for username, role, first in [("rop", Role.ROP, "Rahbar"), ("operator", Role.OPERATOR, "Dilnoza"),
                                          ("ofis", Role.OFFICE_MANAGER, "Aziz")]:
                user, created = User.objects.get_or_create(username=username,
                                                           defaults={"role": role, "first_name": first})
                if created:
                    user.set_password("demo12345")
                    user.save()
            from datetime import time

            from apps.meetings.models import WorkSchedule

            ofis = User.objects.get(username="ofis")
            for weekday in range(6):  # dushanba–shanba, 09:00–18:00, uchrashuv 1 soat
                WorkSchedule.objects.get_or_create(office_manager=ofis, weekday=weekday, start_time=time(9),
                                                   defaults={"end_time": time(18), "slot_minutes": 60})
            self._demo_realty()
            self.stdout.write(self.style.WARNING("Demo xodimlar: rop / operator / ofis, parol: demo12345 "
                                                 "(faqat lokal ishlab chiqish uchun)"))
        self.stdout.write(self.style.SUCCESS("Boshlang'ich sozlamalar tayyor."))

    def _demo_realty(self):
        """Namunaviy loyiha: 2 blok, 9 qavat, 2 podyezd, har qavatda podyezdiga 2 tadan kvartira."""
        from datetime import date
        from decimal import Decimal

        from apps.realty.models import Apartment, Building, Entrance, Project

        project, _ = Project.objects.get_or_create(name="Demo turar-joy majmuasi",
                                                   defaults={"address": "Toshkent, namunaviy manzil"})
        layouts = [(1, Decimal("42.5")), (2, Decimal("61.0")), (3, Decimal("84.3")), (2, Decimal("58.7"))]
        for b_order, (name, ppm) in enumerate([("A blok", Decimal("850")), ("B blok", Decimal("790"))]):
            building, _ = Building.objects.get_or_create(
                project=project, name=name,
                defaults={"floors": 9, "order": b_order, "delivery_date": date(2027, 12, 1)})
            for ent_no in (1, 2):
                entrance, _ = Entrance.objects.get_or_create(building=building, number=ent_no)
                for floor in range(1, 10):
                    for i in range(2):
                        rooms, area = layouts[(ent_no - 1) * 2 + i]
                        number = f"{ent_no}{floor:02d}{i + 1}"
                        price = ppm + (floor - 1) * 10
                        Apartment.objects.get_or_create(building=building, number=number, defaults=dict(
                            entrance=entrance, floor=floor, rooms=rooms, area=area, price_per_m2=price,
                            total_price=(area * price).quantize(Decimal("0.01")), currency="USD"))
