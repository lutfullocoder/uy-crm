import pytest

from apps.configurator.models import CustomField, FieldType, Pipeline, ReferenceItem, ReferenceKind, Stage, StageKind


@pytest.fixture
def funnel(db):
    """Sotuv voronkasi: Yangi -> Aloqa (sifat + budjet majburiy) -> Uchrashuv -> Sotib oldi / Rad etdi."""
    p = Pipeline.objects.create(name="Sotuv")
    budget = CustomField.objects.create(name="Budjet", code="budget", field_type=FieldType.NUMBER)
    CustomField.objects.create(name="Kasbi", code="profession", field_type=FieldType.TEXT, section="office")
    stages = {
        "new": Stage.objects.create(pipeline=p, name="Yangi", order=0),
        "contact": Stage.objects.create(pipeline=p, name="Aloqa", order=1, requirements=["quality"]),
        "meeting": Stage.objects.create(pipeline=p, name="Uchrashuv", order=2, requirements=["meeting"]),
        "won": Stage.objects.create(pipeline=p, name="Sotib oldi", order=3, kind=StageKind.WON),
        "lost": Stage.objects.create(pipeline=p, name="Rad etdi", order=4, kind=StageKind.LOST,
                                     requirements=["loss_reason"]),
    }
    stages["contact"].required_fields.set([budget])
    refs = {
        "instagram": ReferenceItem.objects.create(kind=ReferenceKind.SOURCE, name="Instagram"),
        "walkin": ReferenceItem.objects.create(kind=ReferenceKind.SOURCE, name="O'zi keldi"),
        "expensive": ReferenceItem.objects.create(kind=ReferenceKind.REFUSE_REASON, name="Qimmat"),
    }
    return {"pipeline": p, "stages": stages, "refs": refs}


@pytest.fixture
def new_lead(client_for):
    """Berilgan xodim nomidan lid yaratadi va javobni qaytaradi."""
    def _make(user, phone="+998901234567", **extra):
        res = client_for(user).post("/api/leads/", {"phone": phone, "name": "Aziz", **extra}, format="json")
        assert res.status_code in (200, 201), res.data
        return res.data
    return _make


@pytest.fixture(autouse=True)
def media_tmp(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path


@pytest.fixture
def at():
    """Mahalliy vaqt yordamchisi: at(kun_farqi, soat, daqiqa)."""
    from datetime import datetime, time, timedelta

    from django.utils import timezone

    def _at(days=0, hour=12, minute=0):
        day = timezone.localdate() + timedelta(days=days)
        return timezone.make_aware(datetime.combine(day, time(hour, minute)))
    return _at
