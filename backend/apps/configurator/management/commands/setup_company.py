"""Yangi kompaniya bazasini tayyorlaydi: python manage.py setup_company --soha uy --rop rahbar [--ism Ali]

Soha shabloni qo'llanadi va birinchi ROP yaratiladi. Parol so'raladi (ekranda ko'rinmaydi) va hech qayerga
yozilmaydi. Faqat bo'sh bazada ishlaydi: lid, voronka yoki ROP bo'lsa to'xtaydi."""
from getpass import getpass

from django.core.management.base import BaseCommand, CommandError
from rest_framework.exceptions import ValidationError

from apps.configurator.presets import PRESETS
from apps.configurator.services import company_is_empty, setup_company


class Command(BaseCommand):
    help = "Yangi kompaniya: soha shabloni + birinchi ROP. Soha: " + ", ".join(
        f"{k} — {p.title}" for k, p in PRESETS.items())

    def add_arguments(self, parser):
        parser.add_argument("--soha", required=True, choices=sorted(PRESETS))
        parser.add_argument("--rop", required=True, help="ROP logini")
        parser.add_argument("--ism", default="", help="ROP ismi")

    def handle(self, *args, soha, rop, ism, **opts):
        # Parol so'rashdan oldin tekshiramiz — bekorga kiritmaslik uchun.
        if not company_is_empty():
            raise CommandError("Baza bo'sh emas (lid, voronka yoki ROP bor). Bu buyruq faqat yangi kompaniya uchun.")
        password = getpass(f"{rop} uchun parol: ")
        if password != getpass("Parolni takrorlang: "):
            raise CommandError("Parollar mos kelmadi.")
        try:
            report = setup_company(soha, username=rop, password=password, first_name=ism)
        except ValidationError as e:
            raise CommandError(str(e.detail)) from e
        for line in report:
            self.stdout.write(line)
        self.stdout.write(self.style.SUCCESS(f"Kompaniya tayyor: {PRESETS[soha].title}. ROP: {rop}"))
