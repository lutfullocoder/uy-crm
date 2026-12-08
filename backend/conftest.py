import factory
import pytest
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.configurator.models import CustomField, FieldType, Pipeline, Stage


class UserFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = User
        skip_postgeneration_save = True

    username = factory.Sequence(lambda n: f"user{n}")
    first_name = factory.Faker("first_name")
    role = Role.OPERATOR
    password = factory.PostGenerationMethodCall("set_password", "Parol-12345")

    @factory.post_generation
    def _save(obj, create, extracted, **kwargs):
        if create:
            obj.save()


@pytest.fixture
def make_user(db):
    return UserFactory


@pytest.fixture
def rop(make_user):
    return make_user(role=Role.ROP)


@pytest.fixture
def operator(make_user):
    return make_user(role=Role.OPERATOR)


@pytest.fixture
def office(make_user):
    return make_user(role=Role.OFFICE_MANAGER)


@pytest.fixture
def client_for():
    def _client(user=None):
        c = APIClient()
        if user is not None:
            c.force_authenticate(user)
        return c
    return _client


@pytest.fixture
def pipeline(db):
    p = Pipeline.objects.create(name="Sotuv")
    Stage.objects.create(pipeline=p, name="Yangi", order=0)
    Stage.objects.create(pipeline=p, name="Aloqa", order=1)
    Stage.objects.create(pipeline=p, name="Uchrashuv", order=2)
    return p


@pytest.fixture
def fields(db):
    return {
        "budget": CustomField.objects.create(name="Budjet", code="budget", field_type=FieldType.NUMBER),
        "rooms": CustomField.objects.create(name="Xona", code="rooms", field_type=FieldType.SELECT,
                                            options=["1", "2", "3"]),
        "visit": CustomField.objects.create(name="Kelgan sana", code="visit", field_type=FieldType.DATE),
        "age": CustomField.objects.create(name="Yoshi", code="age", field_type=FieldType.NUMBER, section="office"),
    }


@pytest.fixture(autouse=True)
def _no_auto_distribution_by_default(monkeypatch):
    """Taqsimlash soatga bog'liq — testlar barqaror bo'lishi uchun sukut bo'yicha 'ish vaqti emas'.
    Taqsimlashni tekshiradigan test `work_hours` fixture'ini oladi."""
    from apps.automation import services

    monkeypatch.setattr(services, "is_work_time", lambda now=None: False)


@pytest.fixture
def work_hours(monkeypatch):
    from apps.automation import services

    monkeypatch.setattr(services, "is_work_time", lambda now=None: True)


@pytest.fixture(autouse=True)
def _no_external_calls(monkeypatch, settings):
    """Hech bir test tashqi servisga (Telegram, Meta, onlinePBX) so'rov yubormasin."""
    from apps.automation import telegram
    from apps.integrations import services as integrations
    from apps.telephony import pbx

    def blocked(*args, **kwargs):
        raise AssertionError("Testda tashqi so'rov: mock qiling")

    monkeypatch.setattr(telegram, "api_call", blocked)
    monkeypatch.setattr(integrations, "graph_get", blocked)
    monkeypatch.setattr(pbx, "api_call", blocked)
    settings.TELEGRAM_BOT_TOKEN = ""
    settings.CELERY_TASK_ALWAYS_EAGER = True
    from django.core.cache import cache

    cache.clear()
