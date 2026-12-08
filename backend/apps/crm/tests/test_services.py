import threading

import pytest
from django.db import connection
from rest_framework.exceptions import ValidationError

from apps.crm.models import ContactPhone, Lead
from apps.crm.services import intake_lead, normalize_phone


@pytest.mark.parametrize("raw", ["+998 90 123 45 67", "998901234567", "90 123-45-67", "(90) 1234567",
                                 "+998(90)123-45-67"])
def test_normalize_uz_phone(raw):
    assert normalize_phone(raw) == "+998901234567"


def test_normalize_foreign_phone():
    assert normalize_phone("+7 916 123 45 67") == "+79161234567"


@pytest.mark.parametrize("raw", ["", "12345", "+998 90 123", "abc", "8 916 123 45 67 89 00 11"])
def test_normalize_rejects_garbage(raw):
    with pytest.raises(ValidationError):
        normalize_phone(raw)


@pytest.mark.django_db(transaction=True)
def test_parallel_intake_same_phone_creates_one_lead(funnel):
    """Bir raqam bir vaqtda ikki manbadan tushsa ham bitta lid bo'ladi."""
    from django.db import IntegrityError

    errors = []

    def worker():
        try:
            try:
                intake_lead(phone="+998901112233", name="Parallel")
            except IntegrityError:
                intake_lead(phone="+998901112233", name="Parallel")
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)
        finally:
            connection.close()

    threads = [threading.Thread(target=worker) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert errors == []
    assert ContactPhone.objects.filter(phone="+998901112233").count() == 1
    lead = Lead.objects.get()
    assert lead.repeat_count == 3
