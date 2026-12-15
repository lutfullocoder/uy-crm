"""Soha shablonlari va Ko'chmas mulk moduli (B8, docs/UNIVERSAL.md)."""
from decimal import Decimal

import pytest
from django.core.management import call_command
from rest_framework.exceptions import ValidationError

from apps.configurator.models import CompanySettings, CustomField, ReferenceItem, Stage, TaskType
from apps.configurator.services import apply_preset

pytestmark = pytest.mark.django_db


@pytest.fixture
def seeded(db):
    call_command("seed_defaults")


def _active_stages():
    return list(Stage.objects.filter(is_active=True).order_by("order").values_list("name", flat=True))


def test_dry_run_changes_nothing(seeded):
    before = (_active_stages(), CustomField.objects.filter(is_active=True).count())
    report = apply_preset("kurs", dry_run=True)
    assert "~ etap: Uchrashuv belgilandi → Sinov darsi belgilandi" in report
    assert before == (_active_stages(), CustomField.objects.filter(is_active=True).count())
    assert CompanySettings.get().realty_enabled is True


def test_course_preset_renames_stages_and_keeps_leads(seeded):
    from apps.crm.services import intake_lead

    lead = intake_lead(phone="+998901112233")[0]
    meeting = Stage.objects.get(name="Uchrashuv belgilandi")
    booking = Stage.objects.get(name="Bron qildi")
    lead.stage = booking
    lead.save(update_fields=["stage"])
    other = intake_lead(phone="+998901112244")[0]
    other.stage = meeting
    other.save(update_fields=["stage"])

    apply_preset("kurs")

    meeting.refresh_from_db()
    assert meeting.name == "Sinov darsi belgilandi" and meeting.is_active  # o'sha etap, lid joyida
    other.refresh_from_db()
    assert other.stage_id == meeting.id
    booking.refresh_from_db()
    assert not booking.is_active  # arxivlandi, o'chirilmadi
    lead.refresh_from_db()
    assert lead.stage.name == "To'lov kutilmoqda"
    assert "Bron qildi" not in _active_stages() and "To'ladi" in _active_stages()

    house = CustomField.objects.get(code="budget_usd")
    assert not house.is_active  # nofaol, ma'lumoti saqlanadi
    assert CustomField.objects.get(code="interest_course").is_active
    assert not ReferenceItem.objects.get(name="Planirovka yoqmadi").is_active
    assert TaskType.objects.get(name="Sinov darsi").is_active
    s = CompanySettings.get()
    assert s.realty_enabled is False and s.preset == "kurs"


def test_preset_is_idempotent_and_reversible(seeded):
    apply_preset("kurs")
    assert apply_preset("kurs") == []
    apply_preset("uy")
    assert "Bron qildi" in _active_stages() and "Uchrashuv belgilandi" in _active_stages()
    assert CustomField.objects.get(code="budget_usd").is_active
    assert not CustomField.objects.get(code="interest_course").is_active
    assert CompanySettings.get().realty_enabled is True


def test_preset_keeps_rop_own_settings(seeded):
    mine = CustomField.objects.create(name="Telegram nik", code="tg_nick", field_type="text")
    ReferenceItem.objects.create(kind="source", name="Ko'rgazma")
    apply_preset("kurs")
    mine.refresh_from_db()
    assert mine.is_active and ReferenceItem.objects.get(name="Ko'rgazma").is_active


def test_unknown_preset():
    with pytest.raises(ValidationError):
        apply_preset("restoran")


def test_command_dry_run(seeded, capsys):
    call_command("apply_preset", "umumiy", "--dry-run")
    out = capsys.readouterr().out
    assert "bazaga hech narsa yozilmadi" in out
    assert CompanySettings.get().preset == ""


def test_settings_api_realty_flag(rop, operator, client_for):
    assert client_for(operator).get("/api/config/settings/").data["realty_enabled"] is True
    assert client_for(operator).patch("/api/config/settings/", {"realty_enabled": False},
                                      format="json").status_code == 403
    res = client_for(rop).patch("/api/config/settings/", {"realty_enabled": False, "preset": "x"}, format="json")
    assert res.status_code == 200 and res.data["realty_enabled"] is False and res.data["preset"] == ""
    assert Decimal(res.data["max_discount_percent"]) >= 0
