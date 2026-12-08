import pytest

from apps.configurator.models import Pipeline, Stage, StageKind, TaskType


@pytest.fixture
def funnel(db):
    p = Pipeline.objects.create(name="Sotuv")
    TaskType.objects.create(name="Qo'ng'iroq")
    return {"new": Stage.objects.create(pipeline=p, name="Yangi lid", order=0),
            "contact": Stage.objects.create(pipeline=p, name="Aloqa", order=1),
            "lost": Stage.objects.create(pipeline=p, name="Rad etdi", order=2, kind=StageKind.LOST)}


@pytest.fixture
def operators(make_user):
    from apps.accounts.models import Role

    return [make_user(role=Role.OPERATOR) for _ in range(3)]


@pytest.fixture
def intake(funnel):
    from apps.crm.services import intake_lead

    counter = iter(range(1000, 9999))

    def _make(phone=None, **kw):
        return intake_lead(phone=phone or f"+99890{next(counter):07d}", **kw)[0]
    return _make
