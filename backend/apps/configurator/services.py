"""Konstruktor qoidalari. Boshqa modullar (crm, activity) shu funksiyalar orqali tekshiradi."""
from datetime import date
from decimal import Decimal, InvalidOperation

from django.db import transaction
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Role

from .models import CardSection, CustomField, FieldType, Stage


def _coerce(field: CustomField, value):
    """Qiymatni maydon turiga keltiradi yoki ValueError beradi. None — tozalash."""
    if value is None or value == "":
        return None
    t = field.field_type
    if t == FieldType.TEXT:
        if not isinstance(value, str):
            raise ValueError("matn bo'lishi kerak")
        return value.strip()
    if t == FieldType.NUMBER:
        if isinstance(value, bool):
            raise ValueError("son bo'lishi kerak")
        try:
            num = Decimal(str(value))
        except InvalidOperation:
            raise ValueError("son bo'lishi kerak") from None
        if not num.is_finite():
            raise ValueError("son bo'lishi kerak")
        return int(num) if num == num.to_integral_value() else float(num)
    if t == FieldType.DATE:
        try:
            return date.fromisoformat(str(value)).isoformat()
        except ValueError:
            raise ValueError("sana YYYY-MM-DD ko'rinishida bo'lishi kerak") from None
    if t == FieldType.CHECKBOX:
        if not isinstance(value, bool):
            raise ValueError("true yoki false bo'lishi kerak")
        return value
    if t == FieldType.SELECT:
        if value not in field.options:
            raise ValueError("ro'yxatda yo'q variant")
        return value
    if t == FieldType.MULTISELECT:
        if not isinstance(value, list) or any(v not in field.options for v in value):
            raise ValueError("ro'yxatdagi variantlar massivi bo'lishi kerak")
        return list(dict.fromkeys(value))
    raise ValueError("noma'lum maydon turi")


def visible_sections(role: str) -> set[str]:
    if role in (Role.OFFICE_MANAGER, Role.ROP):
        return {CardSection.OPERATOR, CardSection.OFFICE}
    return {CardSection.OPERATOR}


def validate_custom_data(data: dict, *, role: str, current: dict | None = None) -> dict:
    """Kelgan qiymatlarni tekshiradi va `current` ustiga qo'shib qaytaradi (qisman yangilash).

    Noma'lum yoki o'chirilgan maydon kodi, noto'g'ri tur va rolga ko'rinmaydigan maydonga yozish — xato.
    Eski (o'chirilgan) maydonlarning `current` dagi qiymati saqlanib qoladi: ma'lumot yo'qolmaydi."""
    if not isinstance(data, dict):
        raise ValidationError({"custom_data": "Obyekt (kalit: qiymat) bo'lishi kerak."})
    fields = {f.code: f for f in CustomField.objects.filter(code__in=data.keys(), is_active=True)}
    allowed = visible_sections(role)
    result = dict(current or {})
    errors = {}
    for code, value in data.items():
        field = fields.get(code)
        if field is None:
            errors[code] = "Bunday maydon yo'q yoki o'chirilgan."
            continue
        if field.section not in allowed:
            raise PermissionDenied(f"'{field.name}' maydoniga yozish huquqingiz yo'q.")
        try:
            cleaned = _coerce(field, value)
        except ValueError as exc:
            errors[code] = f"{field.name}: {exc}"
            continue
        if cleaned is None:
            result.pop(code, None)
        else:
            result[code] = cleaned
    if errors:
        raise ValidationError({"custom_data": errors})
    return result


def hidden_field_codes(role: str) -> set[str]:
    """Rolga ko'rinmaydigan maydon kodlari (operator — ofis kartochkasini ko'rmaydi), o'chirilganlari ham."""
    hidden = {CardSection.OPERATOR, CardSection.OFFICE} - visible_sections(role)
    return set(CustomField.objects.filter(section__in=hidden).values_list("code", flat=True)) if hidden else set()


def missing_required_fields(stage: Stage, custom_data: dict) -> list[dict]:
    """Etapga o'tish uchun to'ldirilmagan maydonlar (etapniki + har doim majburiylar)."""
    required = {f.id: f for f in stage.required_fields.filter(is_active=True)}
    for f in CustomField.objects.filter(is_active=True, is_required=True):
        required.setdefault(f.id, f)
    return [
        {"code": f.code, "name": f.name}
        for f in sorted(required.values(), key=lambda f: (f.order, f.id))
        if custom_data.get(f.code) in (None, "", [])
    ]


@transaction.atomic
def reorder(model, ids: list[int], **scope) -> None:
    """`ids` tartibida order = 0, 1, 2… qo'yadi. `scope` — masalan pipeline_id (etaplar uchun)."""
    if len(ids) != len(set(ids)):
        raise ValidationError({"ids": "Takrorlangan id bor."})
    found = set(model.objects.filter(id__in=ids, **scope).values_list("id", flat=True))
    missing = [i for i in ids if i not in found]
    if missing:
        raise ValidationError({"ids": f"Topilmadi: {missing}"})
    for position, obj_id in enumerate(ids):
        model.objects.filter(id=obj_id).update(order=position)


@transaction.atomic
def archive_stage(stage: Stage, move_to: Stage, by=None) -> Stage:
    """Etapni o'chiradi (soft). Undagi lidlar `move_to` ga ko'chiriladi — TZ 3.6."""
    if move_to.id == stage.id:
        raise ValidationError({"move_to": "Boshqa etapni tanlang."})
    if move_to.pipeline_id != stage.pipeline_id or not move_to.is_active:
        raise ValidationError({"move_to": "Etap shu voronkadagi faol etap bo'lishi kerak."})
    if not stage.pipeline.stages.filter(is_active=True).exclude(id=stage.id).exists():
        raise ValidationError({"detail": "Voronkada kamida bitta faol etap qolishi kerak."})
    from apps.crm.services import move_leads_out_of_stage  # aylana importdan qochish

    move_leads_out_of_stage(stage, move_to, by)
    stage.is_active = False
    stage.save(update_fields=["is_active", "updated_at"])
    return stage
