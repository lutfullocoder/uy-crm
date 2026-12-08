import pytest
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Role
from apps.configurator.models import CustomField, FieldType
from apps.configurator.services import missing_required_fields, validate_custom_data

pytestmark = pytest.mark.django_db


def test_valid_data_is_coerced_and_merged(fields):
    result = validate_custom_data({"budget": "55000", "rooms": "2", "visit": "2026-12-08"},
                                  role=Role.OPERATOR, current={"old": "saqlanadi"})
    assert result == {"old": "saqlanadi", "budget": 55000, "rooms": "2", "visit": "2026-12-08"}


def test_null_clears_value(fields):
    assert validate_custom_data({"budget": None}, role=Role.ROP, current={"budget": 1}) == {}


@pytest.mark.parametrize("payload", [
    {"budget": "ko'p"}, {"budget": True}, {"budget": "NaN"}, {"rooms": "9"},
    {"visit": "08.12.2026"}, {"nomalum": 1},
])
def test_invalid_values(fields, payload):
    with pytest.raises(ValidationError):
        validate_custom_data(payload, role=Role.ROP)


def test_inactive_field_rejected(fields):
    CustomField.objects.filter(code="budget").update(is_active=False)
    with pytest.raises(ValidationError):
        validate_custom_data({"budget": 1}, role=Role.ROP)


def test_operator_cannot_write_office_field(fields):
    with pytest.raises(PermissionDenied):
        validate_custom_data({"age": 30}, role=Role.OPERATOR)
    assert validate_custom_data({"age": 30}, role=Role.OFFICE_MANAGER) == {"age": 30}


def test_multiselect_dedup():
    CustomField.objects.create(name="Hudud", code="area", field_type=FieldType.MULTISELECT, options=["A", "B"])
    assert validate_custom_data({"area": ["A", "B", "A"]}, role=Role.ROP) == {"area": ["A", "B"]}


def test_missing_required_fields(pipeline, fields):
    stage = pipeline.stages.first()
    stage.required_fields.set([fields["budget"], fields["rooms"]])
    CustomField.objects.filter(code="visit").update(is_required=True)
    missing = missing_required_fields(stage, {"rooms": "2"})
    assert {m["code"] for m in missing} == {"budget", "visit"}
    assert missing_required_fields(stage, {"rooms": "2", "budget": 0, "visit": "2026-01-01"}) == []
