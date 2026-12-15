"""Soha shablonini qo'llaydi: python manage.py apply_preset kurs [--dry-run]

Hech narsa o'chirilmaydi: boshqa shablonga tegishli maydon, ro'yxat va teglar nofaol bo'ladi, keraksiz etap
arxivlanib lidlari ko'chiriladi. ROP o'zi qo'shgan sozlamalarga tegilmaydi. Avval --dry-run bilan ko'ring."""
from django.core.management.base import BaseCommand, CommandError
from rest_framework.exceptions import ValidationError

from apps.configurator.presets import PRESETS
from apps.configurator.services import apply_preset


class Command(BaseCommand):
    help = "Soha shablonini qo'llaydi: " + ", ".join(f"{k} — {p.title}" for k, p in PRESETS.items())

    def add_arguments(self, parser):
        parser.add_argument("preset", choices=sorted(PRESETS))
        parser.add_argument("--dry-run", action="store_true", help="Faqat ko'rsatadi, bazaga yozmaydi")

    def handle(self, *args, preset, dry_run, **opts):
        try:
            report = apply_preset(preset, dry_run=dry_run)
        except ValidationError as e:
            raise CommandError(str(e.detail)) from e
        for line in report or ["O'zgarish yo'q — shablon allaqachon qo'llangan."]:
            self.stdout.write(line)
        if dry_run:
            self.stdout.write(self.style.WARNING("--dry-run: bazaga hech narsa yozilmadi."))
        else:
            self.stdout.write(self.style.SUCCESS(f"Shablon qo'llandi: {PRESETS[preset].title}"))
