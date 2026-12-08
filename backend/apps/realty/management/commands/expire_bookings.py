"""Muddati o'tgan bronlarni yopadi va kvartirani bo'shatadi. Cron/Celery beat har 5 daqiqada chaqiradi;
API ham ro'yxat/shaxmatka ochilganda o'zi tekshiradi, shuning uchun bu faqat zaxira."""
from django.core.management.base import BaseCommand

from apps.realty.services import expire_due_bookings


class Command(BaseCommand):
    help = "Muddati o'tgan bronlarni yopadi"

    def handle(self, *args, **opts):
        self.stdout.write(f"Yopilgan bronlar: {expire_due_bookings()}")
