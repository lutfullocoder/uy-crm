"""Celery vazifalari. Jadval: config/settings.py CELERY_BEAT_SCHEDULE."""
from celery import shared_task
from django.utils import timezone

from . import services, telegram
from .models import Notification


@shared_task(bind=True, autoretry_for=(telegram.TelegramError,), retry_backoff=30, retry_backoff_max=600,
             max_retries=5)
def send_telegram(self, notification_id: int) -> None:
    n = Notification.objects.select_related("user").filter(pk=notification_id, telegram_sent_at__isnull=True).first()
    if n is None or not n.user.telegram_chat_id or not telegram.enabled():
        return
    text = f"{n.title}\n{n.text}".strip()
    try:
        telegram.send_message(n.user.telegram_chat_id, text)
    except telegram.TelegramError as exc:
        Notification.objects.filter(pk=n.pk).update(telegram_error=str(exc)[:300])
        raise
    Notification.objects.filter(pk=n.pk).update(telegram_sent_at=timezone.now(), telegram_error="")


@shared_task
def distribute_waiting_leads() -> int:
    return services.distribute_waiting()


@shared_task
def remind_due_tasks() -> int:
    return services.remind_due_tasks()


@shared_task
def escalate_overdue_tasks() -> int:
    return services.escalate_overdue_tasks()


@shared_task
def remind_meetings() -> int:
    return services.remind_meetings()


@shared_task
def report_stale_leads() -> int:
    return services.report_stale_leads()


@shared_task
def expire_bookings() -> int:
    from apps.realty.services import expire_due_bookings

    return expire_due_bookings()
