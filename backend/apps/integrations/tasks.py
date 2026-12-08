from celery import shared_task

from . import services


@shared_task(autoretry_for=(services.MetaError,), retry_backoff=60, retry_backoff_max=1800, max_retries=6)
def process_meta_lead(meta_lead_id: int) -> None:
    services.process_meta_lead(meta_lead_id)
