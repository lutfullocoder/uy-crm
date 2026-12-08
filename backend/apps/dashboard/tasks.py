from celery import shared_task
from django.utils import timezone

from apps.automation.models import NotificationKind
from apps.automation.services import active_rops, notify
from apps.configurator.models import CompanySettings

from . import services


def send_daily_report(now=None) -> int:
    """Sozlamadagi vaqtdan keyin har ROP'ga kuniga bir marta (key bo'yicha takrorlanmaydi)."""
    local = timezone.localtime(now or timezone.now())
    if local.time() < CompanySettings.get().daily_report_time:
        return 0
    day = local.date()
    text = None
    sent = 0
    for rop in active_rops():
        text = text or services.daily_report_text(day)
        if notify(rop, NotificationKind.DAILY_REPORT, f"Kunlik hisobot {day:%d.%m.%Y}", text,
                  key=f"daily:{day.isoformat()}", dedupe_minutes=24 * 60):
            sent += 1
    return sent


@shared_task(name="apps.dashboard.tasks.daily_report")
def daily_report() -> int:
    return send_daily_report()
