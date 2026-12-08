import pytest
from django.core.management import call_command

from apps.configurator.models import CustomField, Pipeline, ReferenceItem, Stage

pytestmark = pytest.mark.django_db


def test_seed_is_idempotent():
    call_command("seed_defaults")
    counts = (Pipeline.objects.count(), Stage.objects.count(), CustomField.objects.count(),
              ReferenceItem.objects.count())
    call_command("seed_defaults")
    assert counts == (Pipeline.objects.count(), Stage.objects.count(), CustomField.objects.count(),
                      ReferenceItem.objects.count())
    assert Stage.objects.filter(name="Uchrashuv belgilandi", requirements__contains=["meeting"]).exists()
