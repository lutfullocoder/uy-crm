"""Yangi kompaniya: setup_company buyrug'i (shablon + birinchi ROP, faqat bo'sh bazada)."""
import pytest
from django.core.management import CommandError, call_command

from apps.accounts.models import Role, User
from apps.configurator.models import CompanySettings, Pipeline, Stage

pytestmark = pytest.mark.django_db

PAROL = "Kuchli-parol-2026"


@pytest.fixture
def parol(monkeypatch):
    answers = []

    def fake(prompt=""):
        return answers.pop(0)

    monkeypatch.setattr("apps.configurator.management.commands.setup_company.getpass", fake)
    return answers


def test_kurs_company(parol):
    parol.extend([PAROL, PAROL])
    call_command("setup_company", soha="kurs", rop="rahbar", ism="Ali")
    rop = User.objects.get(username="rahbar")
    assert rop.role == Role.ROP and rop.first_name == "Ali"
    assert rop.check_password(PAROL)
    assert Pipeline.objects.count() == 1
    assert Stage.objects.filter(name="Sinov darsi belgilandi", is_active=True).exists()
    settings_obj = CompanySettings.get()
    assert settings_obj.preset == "kurs" and settings_obj.realty_enabled is False


def test_uy_company_enables_realty(parol):
    parol.extend([PAROL, PAROL])
    call_command("setup_company", soha="uy", rop="rahbar")
    assert CompanySettings.get().realty_enabled is True
    assert Stage.objects.filter(name="Bron qildi", is_active=True).exists()


def test_refuses_non_empty_db_before_asking_password(parol):
    call_command("seed_defaults")
    with pytest.raises(CommandError, match="bo'sh emas"):
        call_command("setup_company", soha="uy", rop="rahbar")
    assert not User.objects.filter(username="rahbar").exists()


def test_refuses_when_rop_exists(parol):
    User.objects.create_user(username="eski", role=Role.ROP)
    with pytest.raises(CommandError, match="bo'sh emas"):
        call_command("setup_company", soha="uy", rop="rahbar")


def test_password_mismatch_writes_nothing(parol):
    parol.extend([PAROL, PAROL + "x"])
    with pytest.raises(CommandError, match="mos kelmadi"):
        call_command("setup_company", soha="uy", rop="rahbar")
    assert not Pipeline.objects.exists() and not User.objects.exists()


def test_weak_password_writes_nothing(parol):
    parol.extend(["123", "123"])
    with pytest.raises(CommandError):
        call_command("setup_company", soha="uy", rop="rahbar")
    assert not Pipeline.objects.exists() and not User.objects.exists()
