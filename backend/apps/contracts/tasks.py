from celery import shared_task

from . import services


@shared_task(name="apps.contracts.tasks.payment_reminders")
def payment_reminders() -> dict:
    return {"upcoming": services.remind_upcoming_payments(), "overdue": services.handle_overdue_payments()}
