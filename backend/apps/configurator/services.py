"""Konstruktor qoidalari. Boshqa modullar (crm, activity) shu funksiyalar orqali tekshiradi."""
import re
from datetime import date
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import Q
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Role, User

from .formula import evaluate
from .models import CompanySettings, CustomField, FieldAccess, FieldType, Pipeline, ReferenceItem, Stage, Tag, TaskType

URL_RE = re.compile(r"^https?://[^\s/$.?#].[^\s]*$", re.IGNORECASE)


def _coerce(field: CustomField, value):
    """Qiymatni maydon turiga keltiradi yoki ValueError beradi. None — tozalash."""
    if value is None or value == "":
        return None
    t = field.field_type
    if t in (FieldType.TEXT, FieldType.LONG_TEXT):
        if not isinstance(value, str):
            raise ValueError("matn bo'lishi kerak")
        value = value.strip()
        if len(value) > (5000 if t == FieldType.LONG_TEXT else 500):
            raise ValueError("matn juda uzun")
        return value
    if t == FieldType.PHONE:
        from apps.crm.services import clean_phone  # aylana importdan qochish

        try:
            return clean_phone(value)
        except ValidationError:
            raise ValueError("telefon kiritilmagan") from None
    if t == FieldType.URL:
        value = str(value).strip()
        if not URL_RE.match(value) or len(value) > 500:
            raise ValueError("havola http:// yoki https:// bilan boshlanishi kerak")
        return value
    if t == FieldType.USER:
        if isinstance(value, bool) or not str(value).isdigit():
            raise ValueError("xodim id'si bo'lishi kerak")
        if not User.objects.filter(pk=int(value), is_active=True).exists():
            raise ValueError("bunday faol xodim yo'q")
        return int(value)
    if t in (FieldType.NUMBER, FieldType.MONEY):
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


def access_map(role: str, *, active_only: bool = False) -> dict[str, str]:
    """{kod: edit/view/hidden} — shu rol uchun. Arxivlangan maydonlar ham (lentadagi tarix uchun)."""
    qs = CustomField.objects.all()
    if active_only:
        qs = qs.filter(is_active=True)
    return {f.code: f.access_for(role) for f in qs}


def apply_formulas(data: dict) -> dict:
    """Faol formula maydonlarini qayta hisoblaydi (qo'lda yozilmaydi)."""
    result = dict(data)
    for f in CustomField.objects.filter(is_active=True, field_type=FieldType.FORMULA):
        value = evaluate(f.formula, result)
        if value is None:
            result.pop(f.code, None)
        else:
            result[f.code] = value
    return result


def validate_custom_data(data: dict, *, role: str, current: dict | None = None) -> dict:
    """Kelgan qiymatlarni tekshiradi va `current` ustiga qo'shib qaytaradi (qisman yangilash).

    Noma'lum yoki arxivlangan maydon kodi, noto'g'ri tur va rol tahrirlay olmaydigan maydonga yozish — xato.
    Arxivlangan maydonlarning `current` dagi qiymati saqlanib qoladi: ma'lumot yo'qolmaydi.
    Formula maydonlari oxirida qayta hisoblanadi."""
    if not isinstance(data, dict):
        raise ValidationError({"custom_data": "Obyekt (kalit: qiymat) bo'lishi kerak."})
    fields = {f.code: f for f in CustomField.objects.filter(code__in=data.keys(), is_active=True)}
    result = dict(current or {})
    errors = {}
    for code, value in data.items():
        field = fields.get(code)
        if field is None:
            errors[code] = "Bunday maydon yo'q yoki o'chirilgan."
            continue
        if field.field_type == FieldType.FORMULA:
            errors[code] = f"{field.name}: hisoblanadigan maydon, qo'lda o'zgartirilmaydi."
            continue
        if field.access_for(role) != FieldAccess.EDIT:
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
    return apply_formulas(result)


def hidden_field_codes(role: str) -> set[str]:
    """Rolga ko'rinmaydigan maydon kodlari (sukut: operator ofis kartochkasini ko'rmaydi), arxivlanganlari ham."""
    return {code for code, a in access_map(role).items() if a == FieldAccess.HIDDEN}


def readonly_field_codes(role: str) -> set[str]:
    """Rol to'ldira olmaydigan maydonlar (yashirin yoki faqat ko'radi)."""
    return {code for code, a in access_map(role).items() if a != FieldAccess.EDIT}


def fields_for_pipeline(pipeline_id: int | None):
    """Shu voronka lidlarida ko'rinadigan faol maydonlar: voronkaga bog'lanmaganlar (hammaga) + shu voronkaniki."""
    qs = CustomField.objects.filter(is_active=True)
    if pipeline_id is None:
        return qs
    linked = CustomField.pipelines.through.objects.filter(pipeline_id=pipeline_id).values("customfield_id")
    anywhere = CustomField.pipelines.through.objects.values("customfield_id")
    return qs.filter(Q(id__in=linked) | ~Q(id__in=anywhere))


def missing_required_fields(stage: Stage, custom_data: dict) -> list[dict]:
    """Etapga o'tish uchun to'ldirilmagan maydonlar (etapniki + har doim majburiylar)."""
    required = {f.id: f for f in stage.required_fields.filter(is_active=True)}
    for f in fields_for_pipeline(stage.pipeline_id).filter(is_required=True):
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


# ---------- soha shablonlari (B8) ----------

class _DryRun(Exception):
    pass


def apply_preset(key: str, *, dry_run: bool = False) -> list[str]:
    """Shablonni qo'llaydi va nima o'zgarganini qaytaradi. Faqat shablonlarga tegishli narsalarga tegadi;
    o'chirmaydi — nofaol qiladi. Etap qayta nomlanadi (lidlari joyida), keraksiz etap lidlari bilan ko'chiriladi."""
    from .presets import PRESETS

    if key not in PRESETS:
        raise ValidationError({"preset": f"Bunday shablon yo'q. Bor: {', '.join(PRESETS)}."})
    report: list[str] = []
    try:
        with transaction.atomic():
            _apply(PRESETS[key], PRESETS.values(), report)
            if dry_run:
                raise _DryRun
    except _DryRun:
        pass
    return report


def _apply(preset, all_presets, report: list[str]) -> None:
    others = [p for p in all_presets if p.key != preset.key]

    # Maydonlar — kod bo'yicha.
    wanted = {f.code for f in preset.fields}
    fields = {}
    for order, f in enumerate(preset.fields):
        values = dict(name=f.name, field_type=f.field_type, section=f.section, group=f.group,
                      options=list(f.options), order=order, is_active=True)
        obj = CustomField.objects.filter(code=f.code).first()
        if obj is None:
            obj = CustomField.objects.create(code=f.code, **values)
            report.append(f"+ maydon: {f.name}")
        else:
            changed = {k: v for k, v in values.items() if getattr(obj, k) != v}
            if changed:
                for k, v in changed.items():
                    setattr(obj, k, v)
                obj.save()
                if changed.keys() - {"order"}:
                    report.append(f"~ maydon: {f.name}")
        fields[f.code] = obj
    foreign = {f.code for p in others for f in p.fields} - wanted
    for obj in CustomField.objects.filter(code__in=foreign, is_active=True):
        obj.is_active = False
        obj.save(update_fields=["is_active", "updated_at"])
        report.append(f"- maydon nofaol: {obj.name}")

    # Etaplar — slot bo'yicha (asosiy voronkada).
    pipeline = (Pipeline.objects.filter(is_active=True).order_by("order", "id").first()
                or Pipeline.objects.create(name="Sotuv bo'limi", order=0))
    names_by_slot: dict[str, set[str]] = {}
    for p in all_presets:
        for st in p.stages:
            names_by_slot.setdefault(st.slot, set()).add(st.name)
    stage_of: dict[str, Stage] = {}
    for order, st in enumerate(preset.stages):
        obj = (pipeline.stages.filter(name=st.name).order_by("-is_active", "id").first()
               or pipeline.stages.filter(name__in=names_by_slot[st.slot], is_active=True).order_by("id").first())
        values = dict(name=st.name, color=st.color, kind=st.kind, requirements=list(st.requirements),
                      instruction=st.instruction, order=order, is_active=True)
        if obj is None:
            obj = Stage.objects.create(pipeline=pipeline, **values)
            report.append(f"+ etap: {st.name}")
        else:
            old_name = obj.name
            for k, v in values.items():
                setattr(obj, k, v)
            obj.save()
            if old_name != st.name:
                report.append(f"~ etap: {old_name} → {st.name}")
        obj.required_fields.set([fields[c] for c in st.fields])
        stage_of[st.slot] = obj
    used = {s.id for s in stage_of.values()}
    for slot, names in names_by_slot.items():
        for obj in pipeline.stages.filter(name__in=names, is_active=True).exclude(id__in=used):
            target = stage_of.get(preset.fallback.get(slot, "")) or stage_of["new"]
            archive_stage(obj, target)
            report.append(f"- etap arxivlandi: {obj.name} (lidlari → {target.name})")

    # Ro'yxatlar, vazifa turlari, teglar — nom bo'yicha.
    for kind in {k for p in all_presets for k in p.references}:
        mine = list(preset.references.get(kind, ()))
        foreign = {n for p in others for n in p.references.get(kind, ())} - set(mine)
        _sync_names(ReferenceItem.objects.filter(kind=kind), mine, foreign, report, "ro'yxat", {"kind": kind})
    _sync_names(TaskType.objects.all(), list(preset.task_types),
                {n for p in others for n in p.task_types} - set(preset.task_types), report, "vazifa turi")
    tag_names = [n for n, _ in preset.tags]
    _sync_names(Tag.objects.all(), tag_names, {n for p in others for n, _ in p.tags} - set(tag_names), report, "teg",
                colors=dict(preset.tags))

    settings_obj = CompanySettings.get()
    if settings_obj.realty_enabled != preset.realty_enabled:
        state = "yoqildi" if preset.realty_enabled else "o'chirildi"
        report.append(f"~ Ko'chmas mulk moduli: {state}")
    settings_obj.realty_enabled, settings_obj.preset = preset.realty_enabled, preset.key
    settings_obj.save()


def _sync_names(qs, names: list[str], foreign: set[str], report: list[str], label: str, extra: dict | None = None,
                colors: dict | None = None) -> None:
    for order, name in enumerate(names):
        obj = qs.filter(name=name).first()
        if obj is None:
            defaults = {**(extra or {}), "name": name, "order": order}
            if colors:
                defaults["color"] = colors[name]
            qs.model.objects.create(**defaults)
            report.append(f"+ {label}: {name}")
        elif not obj.is_active:
            obj.is_active = True
            obj.save(update_fields=["is_active", "updated_at"])
            report.append(f"+ {label} yoqildi: {name}")
    for obj in qs.filter(name__in=foreign, is_active=True):
        obj.is_active = False
        obj.save(update_fields=["is_active", "updated_at"])
        report.append(f"- {label} nofaol: {obj.name}")


# ---------- voronkalar ----------

BLANK_STAGES = (
    ("Yangi lid", "#2F80ED", "open"),
    ("Sotildi", "#27AE60", "won"),
    ("Rad etdi", "#E5484D", "lost"),
)


@transaction.atomic
def create_pipeline(name: str, *, template: str = "", copy_from: Pipeline | None = None) -> Pipeline:
    """Yangi voronka: soha shablonidan (etaplar va maydonlar), mavjud voronkadan nusxa (etaplar, talablar,
    majburiy maydonlar, maydon bog'lanishlari, jamoa) yoki bo'sh (Yangi lid / Sotildi / Rad etdi).
    Mavjud voronkalar, ularning etaplari va lidlariga tegilmaydi."""
    name = name.strip()
    if not name:
        raise ValidationError({"name": "Voronka nomini yozing."})
    if template and copy_from:
        raise ValidationError({"template": "Shablon yoki nusxadan birini tanlang."})
    order = (Pipeline.objects.order_by("-order").values_list("order", flat=True).first() or 0) + 1
    pipeline = Pipeline.objects.create(name=name, order=order)

    if copy_from is not None:
        for st in copy_from.stages.filter(is_active=True).order_by("order", "id").prefetch_related("required_fields"):
            new = Stage.objects.create(pipeline=pipeline, name=st.name, color=st.color, kind=st.kind,
                                       requirements=list(st.requirements), instruction=st.instruction, order=st.order)
            new.required_fields.set(st.required_fields.all())
        for f in CustomField.objects.filter(pipelines=copy_from):
            f.pipelines.add(pipeline)
        pipeline.members.set(copy_from.members.all())
        return pipeline

    if template:
        from .presets import PRESETS

        preset = PRESETS.get(template)
        if preset is None:
            raise ValidationError({"template": f"Bunday shablon yo'q. Bor: {', '.join(PRESETS)}."})
        fields = {}
        for order_, f in enumerate(preset.fields):
            obj = CustomField.objects.filter(code=f.code).first()
            if obj is None:
                obj = CustomField.objects.create(code=f.code, name=f.name, field_type=f.field_type, section=f.section,
                                                 group=f.group, options=list(f.options), order=order_)
                obj.pipelines.add(pipeline)
            elif not obj.is_active:
                # Boshqa soha shablonidan qolgan nofaol maydon — faqat shu voronka uchun yoqiladi.
                obj.is_active = True
                obj.save(update_fields=["is_active", "updated_at"])
                obj.pipelines.set([pipeline])
            elif obj.pipelines.exists():
                obj.pipelines.add(pipeline)
            fields[f.code] = obj
        for order_, st in enumerate(preset.stages):
            stage = Stage.objects.create(pipeline=pipeline, name=st.name, color=st.color, kind=st.kind,
                                         requirements=list(st.requirements), instruction=st.instruction, order=order_)
            stage.required_fields.set([fields[c] for c in st.fields if c in fields])
        return pipeline

    for order_, (stage_name, color, kind) in enumerate(BLANK_STAGES):
        Stage.objects.create(pipeline=pipeline, name=stage_name, color=color, kind=kind, order=order_)
    return pipeline


@transaction.atomic
def deactivate_pipeline(pipeline: Pipeline) -> None:
    """Voronkani o'chiradi (soft). Ochiq lidi bor yoki oxirgi faol voronka bo'lsa — taqiq."""
    from apps.crm.models import Lead  # aylana importdan qochish
    from apps.integrations.models import LeadForm, MetaPage

    # Hamma faol voronkalar qulflanadi: ikki parallel o'chirish oxirgisini ham o'chirib yubormasin.
    list(Pipeline.objects.select_for_update().filter(is_active=True).values_list("id", flat=True))
    if not Pipeline.objects.filter(is_active=True).exclude(pk=pipeline.pk).exists():
        raise ValidationError({"detail": "Oxirgi faol voronkani o'chirib bo'lmaydi."})
    open_count = Lead.objects.filter(pipeline=pipeline, closed_at__isnull=True).count()
    if open_count:
        raise ValidationError({"detail": f"Voronkada {open_count} ta ochiq lid bor. Avval ularni yoping yoki "
                                         "boshqa voronkaga o'tkazing."})
    linked = [f"forma «{f.name}»" for f in LeadForm.objects.filter(pipeline=pipeline, is_active=True)]
    linked += [f"Meta «{p.name}»" for p in MetaPage.objects.filter(pipeline=pipeline, is_active=True)]
    if linked:
        raise ValidationError({"detail": f"Voronkaga integratsiya ulangan ({', '.join(linked)}). "
                                         "Avval ularni boshqa voronkaga ulang."})
    pipeline.is_active = False
    pipeline.save(update_fields=["is_active", "updated_at"])


# ---------- yangi kompaniya ----------

def company_is_empty() -> bool:
    """Bazada hali ish boshlanmaganmi: lid, voronka va ROP yo'q."""
    from apps.crm.models import Lead

    return not (Lead.objects.exists() or Pipeline.objects.exists() or User.objects.filter(role=Role.ROP).exists())


@transaction.atomic
def setup_company(soha: str, *, username: str, password: str, first_name: str = "") -> list[str]:
    """Yangi kompaniya bazasini tayyorlaydi: soha shabloni (voronka, etaplar, maydonlar, ro'yxatlar) va birinchi
    ROP. Faqat bo'sh bazada ishlaydi — mavjud kompaniya ma'lumotiga tegmaslik uchun."""
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as DjangoValidationError

    from .presets import PRESETS

    if soha not in PRESETS:
        raise ValidationError({"soha": f"Bunday soha yo'q. Bor: {', '.join(PRESETS)}."})
    if not company_is_empty():
        raise ValidationError({"baza": "Baza bo'sh emas (lid, voronka yoki ROP bor). Bu buyruq faqat yangi "
                                       "kompaniya uchun — mavjud ma'lumotga tegilmaydi."})
    if User.objects.filter(username=username).exists():
        raise ValidationError({"username": "Bu login band."})
    user = User(username=username, role=Role.ROP, first_name=first_name)
    try:
        validate_password(password, user)
    except DjangoValidationError as e:
        raise ValidationError({"parol": list(e.messages)}) from e
    report = apply_preset(soha)
    user.set_password(password)
    user.save()
    report.append(f"+ ROP: {username}")
    return report
