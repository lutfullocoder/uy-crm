import hashlib
import hmac
import json
import logging
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Role, User
from apps.crm.models import EventKind, Lead, LeadEvent
from apps.crm.services import clean_phone, intake_lead, log_event, normalize_phone

from .models import LeadForm, MetaLead, MetaLeadStatus, MetaPage

log = logging.getLogger(__name__)
UTM_KEYS = ("utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term")
MAX_EXTRA_FIELDS = 30


def _clip(value, n=300) -> str:
    return str(value if value is not None else "").strip()[:n]


def _intake(**kwargs) -> tuple[Lead, bool]:
    try:
        with transaction.atomic():
            return intake_lead(**kwargs)
    except IntegrityError:  # bir xil raqam bir vaqtda ikki manbadan
        return intake_lead(**kwargs)


# ---------- sayt formasi ----------

TELEGRAM_FIELD = "tg_username"  # lid kartochkasidagi "Telegram username" maydoni kodi


def clean_telegram(raw) -> str:
    """'@ali', 'https://t.me/ali', 't.me/ali', '123456789' -> 'ali' / '123456789'."""
    text = _clip(raw, 100)
    for prefix in ("https://", "http://"):
        text = text.removeprefix(prefix)
    text = text.removeprefix("t.me/").removeprefix("telegram.me/").lstrip("@").strip("/ ")
    return text if re.fullmatch(r"[A-Za-z0-9_]{3,64}", text) else ""


CHECK_PHONE_TAG = "Raqamni tekshiring"  # raqam tanilmasa (chala, matn) lid shu teg bilan tushadi


def _check_phone_tag():
    from apps.configurator.models import Tag

    tag, _ = Tag.objects.get_or_create(name=CHECK_PHONE_TAG, defaults={"color": "#E5484D"})
    return tag if tag.is_active else None  # ROP o'chirib qo'ysa — qo'yilmaydi


def _apply_form_extras(lead: Lead, form: LeadForm, telegram: str, *, phone_ok: bool = True) -> None:
    """Formaning teglari va Telegram username lidga qo'yiladi (bor bo'lsa — tegilmaydi).
    Raqam tanilmagan bo'lsa "Raqamni tekshiring" tegi ham qo'shiladi."""
    from apps.configurator.models import CustomField

    have = set(lead.tags.values_list("id", flat=True))
    tags = list(form.tags.filter(is_active=True))
    if not phone_ok and (check := _check_phone_tag()):
        tags.append(check)
    for tag in tags:
        if tag.id not in have:
            lead.tags.add(tag)
            log_event(lead, EventKind.TAG_ADDED, None, tag={"id": tag.id, "name": tag.name}, auto=True)
    if telegram and not (lead.custom_data or {}).get(TELEGRAM_FIELD) \
            and CustomField.objects.filter(code=TELEGRAM_FIELD, is_active=True).exists():
        lead.custom_data = {**(lead.custom_data or {}), TELEGRAM_FIELD: telegram}
        lead.save(update_fields=["custom_data", "updated_at"])
        log_event(lead, EventKind.FIELD_CHANGED, None, field=f"cf:{TELEGRAM_FIELD}", old=None, new=telegram)


def _repeat_application(lead: Lead, form: LeadForm) -> None:
    """Raqam bazada bor (TZ v2, 1.3): yangi lid ochilmaydi — mavjud lidga izoh va qo'ng'iroq vazifasi."""
    from apps.activity.models import Note, Task
    from apps.configurator.models import CompanySettings, TaskType

    now = timezone.now()
    note = Note.objects.create(lead=lead, author=None,
                               text=f"Qayta ariza qoldirdi: «{form.name}», {timezone.localtime(now):%d.%m.%Y %H:%M}")
    log_event(lead, EventKind.NOTE_ADDED, None, note_id=note.id, auto=True)
    owner = lead.responsible
    if lead.closed_at or owner is None or not owner.is_active:
        return
    # lid hozirgina taqsimlangan bo'lsa, taqsimlash o'zi qo'ng'iroq vazifasini qo'ygan
    if Task.objects.filter(lead=lead, completed_at__isnull=True, created_at__gte=now - timedelta(minutes=1)).exists():
        return
    task = Task.objects.create(
        lead=lead, responsible=owner, text=f"Qayta ariza («{form.name}») — qo'ng'iroq qiling",
        task_type=TaskType.objects.filter(is_active=True, name__iexact="Qo'ng'iroq").first(),
        due_at=now + timedelta(minutes=CompanySettings.get().first_call_minutes))
    log_event(lead, EventKind.TASK_CREATED, None, task_id=task.id, text=task.text, due_at=task.due_at.isoformat(),
              responsible={"id": owner.id, "name": str(owner)}, auto=True)


def submit_form(form: LeadForm, data: dict) -> Lead:
    # Chet el raqami ("+" va 10–15 raqam) ham qabul qilinadi; tanilmagan raqam (chala, matn) rad etilmaydi —
    # kiritilgandek saqlanib, lid "Raqamni tekshiring" tegi bilan tushadi (DECISIONS B13).
    raw_phone = _clip(data.get("phone"), 200)
    try:
        phone, phone_ok = normalize_phone(raw_phone), True
    except ValidationError:
        phone, phone_ok = clean_phone(raw_phone), False
    utm = {k: _clip(data[k], 200) for k in UTM_KEYS if data.get(k)}
    extra = {}
    for key, value in (data.get("fields") or {}).items() if isinstance(data.get("fields"), dict) else []:
        if len(extra) >= MAX_EXTRA_FIELDS:
            break
        extra[_clip(key, 60)] = _clip(value, 500)
    telegram = clean_telegram(data.get("telegram"))
    if not telegram and not phone_ok and (m := re.search(r"@([A-Za-z0-9_]{3,64})", raw_phone)):
        telegram = m.group(1)  # "Telegramdan bog'lanishsin, @ali" — telefon o'rniga username yozilgan
    with transaction.atomic():
        lead, created = _intake(phone=phone, name=_clip(data.get("name"), 150),
                                source=form.source, pipeline=form.pipeline, campaign=utm.get("utm_campaign", ""),
                                utm=utm, stage=form.stage, assignee=form.responsible)
        log_event(lead, EventKind.FORM_SUBMITTED, None, channel="site", form={"id": form.id, "name": form.name},
                  page_url=_clip(data.get("page_url"), 500), comment=_clip(data.get("comment"), 2000),
                  utm=utm, fields=extra, telegram=telegram,
                  **({"external_id": data["external_id"]} if data.get("external_id") else {}))
        _apply_form_extras(lead, form, telegram, phone_ok=phone_ok)
        if data.get("custom"):
            _apply_custom(lead, data["custom"])
        if not created:
            _repeat_application(lead, form)
        LeadForm.objects.filter(pk=form.pk).update(submissions=F("submissions") + 1,
                                                   last_submission_at=timezone.now())
    return lead


def _apply_custom(lead: Lead, values: dict) -> None:
    """Jadvaldan kelgan qo'shimcha maydonlar: faqat bo'shlari to'ldiriladi; noto'g'ri qiymat o'tkazib yuboriladi
    (lid baribir yaratiladi, ustun lentada «qo'shimcha» bo'lib qoladi)."""
    from apps.configurator.services import validate_custom_data

    current = dict(lead.custom_data or {})
    changed = []
    for code, value in values.items():
        if current.get(code) not in (None, "", []) or not str(value).strip():
            continue
        try:
            current = validate_custom_data({code: value}, role=Role.ROP, current=current)
        except (ValidationError, PermissionDenied):
            continue
        changed.append(code)
    if changed:
        lead.custom_data = current
        lead.save(update_fields=["custom_data", "updated_at"])
        for code in changed:
            log_event(lead, EventKind.FIELD_CHANGED, None, field=f"cf:{code}", old=None, new=current.get(code))


# ---------- Google Sheets ----------

SHEET_KEYS = {"phone", "name", "comment", "telegram", "page_url", *UTM_KEYS}
MAX_SHEET_ROWS = 100


def map_sheet_row(form: LeadForm, row: dict) -> dict:
    """Jadval qatori ({ustun: qiymat}) → forma ma'lumoti. Moslash `form.field_map` bo'yicha; moslanmagan
    ustunlar `fields` (lentada ko'rinadi), `cf:<kod>` — lid kartasidagi qo'shimcha maydon."""
    mapping = {str(k).strip().lower(): v for k, v in (form.field_map or {}).items()}
    data: dict = {"fields": {}, "custom": {}}
    for header, value in row.items():
        text = _clip(value, 2000)
        if not text:
            continue
        target = mapping.get(str(header).strip().lower(), "")
        if target in SHEET_KEYS:
            data[target] = f"{data[target]}, {text}" if target == "comment" and data.get(target) else text
        elif target.startswith("cf:"):
            data["custom"][target[3:]] = text
        elif target != "skip" and len(data["fields"]) < MAX_EXTRA_FIELDS:
            data["fields"][_clip(header, 60)] = _clip(text, 500)
    return data


def submit_sheet_rows(form: LeadForm, rows: list[dict]) -> list[dict]:
    """Apps Script paketi: har qator uchun natija. `external_id` (jadval + qator) takror kelsa — qayta ishlanmaydi.
    Telefonsiz qator rad etiladi (skript keyingi safar yubormaydi — qator o'zi tuzatilishi kerak)."""
    results = []
    for item in rows[:MAX_SHEET_ROWS]:
        ext = _clip(item.get("external_id"), 120)
        if ext and LeadEvent.objects.filter(kind=EventKind.FORM_SUBMITTED, data__form__id=form.id,
                                            data__external_id=ext).exists():
            results.append({"external_id": ext, "status": "duplicate"})
            continue
        data = map_sheet_row(form, item.get("row") or {})
        if not data.get("phone"):
            results.append({"external_id": ext, "status": "error", "error": "Telefon ustuni bo'sh yoki moslanmagan."})
            continue
        data["external_id"] = ext
        try:
            submit_form(form, data)
        except ValidationError as exc:
            results.append({"external_id": ext, "status": "error", "error": _clip(exc.detail, 200)})
            continue
        results.append({"external_id": ext, "status": "ok"})
    return results


# ---------- Meta (Facebook/Instagram) lid formalari ----------

class MetaError(Exception):
    pass


def verify_meta_signature(body: bytes, header: str) -> bool:
    secret = settings.META_APP_SECRET
    if not secret or not header or not header.startswith("sha256="):
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header.removeprefix("sha256="))


def register_meta_webhook(payload: dict) -> list[int]:
    """Webhookdan kelgan leadgen'larni yozib qo'yadi (tez javob berish uchun); o'qish fon vazifasida."""
    new_ids = []
    for entry in payload.get("entry") or []:
        for change in entry.get("changes") or []:
            if change.get("field") != "leadgen":
                continue
            value = change.get("value") or {}
            leadgen_id = _clip(value.get("leadgen_id"), 40)
            if not leadgen_id:
                continue
            obj, created = MetaLead.objects.get_or_create(leadgen_id=leadgen_id, defaults={
                "page_id": _clip(value.get("page_id") or entry.get("id"), 40),
                "form_id": _clip(value.get("form_id"), 40), "raw": {"webhook": value}})
            if created:
                new_ids.append(obj.id)
    return new_ids


def graph_get(path: str, params: dict, timeout: int = 15) -> dict:
    """Testlarda almashtiriladi — tashqariga so'rov ketmaydi."""
    url = f"https://graph.facebook.com/{settings.META_GRAPH_VERSION}/{path}?{urllib.parse.urlencode(params)}"
    try:
        with urllib.request.urlopen(url, timeout=timeout) as resp:  # noqa: S310
            return json.loads(resp.read())
    except urllib.error.HTTPError as exc:
        body = exc.read().decode(errors="replace")[:200]
        raise MetaError(f"HTTP {exc.code}: {body}") from None
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        raise MetaError(str(exc)[:200]) from None


PHONE_KEYS = ("phone_number", "phone", "telefon", "номер_телефона")
NAME_KEYS = ("full_name", "name", "ism", "имя")


def parse_field_data(field_data: list) -> tuple[str, str, dict]:
    values = {}
    for item in field_data or []:
        name = _clip(item.get("name"), 60).lower()
        vals = item.get("values") or []
        values[name] = _clip(vals[0] if vals else "", 500)
    phone = next((values[k] for k in PHONE_KEYS if values.get(k)), "")
    name = next((values[k] for k in NAME_KEYS if values.get(k)), "")
    if not name and (values.get("first_name") or values.get("last_name")):
        name = f"{values.get('first_name', '')} {values.get('last_name', '')}".strip()
    used = set(PHONE_KEYS) | set(NAME_KEYS) | {"first_name", "last_name"}
    return phone, name, {k: v for k, v in values.items() if k not in used}


def process_meta_lead(meta_lead_id: int) -> MetaLead:
    """Graph API'dan lid ma'lumotini o'qiydi va CRM'ga kiritadi. Tarmoq xatosida MetaError (qayta urinish)."""
    ml = MetaLead.objects.get(pk=meta_lead_id)
    if ml.status == MetaLeadStatus.DONE:
        return ml
    page = MetaPage.objects.filter(page_id=ml.page_id, is_active=True).first()
    if page is None:
        return _finish(ml, MetaLeadStatus.SKIPPED, f"Sahifa {ml.page_id} ulanmagan yoki o'chirilgan")
    MetaLead.objects.filter(pk=ml.pk).update(attempts=F("attempts") + 1)
    try:
        data = graph_get(ml.leadgen_id, {"access_token": page.access_token,
                                         "fields": "field_data,created_time,ad_name,adset_name,campaign_name,form_id"})
    except MetaError as exc:
        _finish(ml, MetaLeadStatus.FAILED, str(exc))
        raise
    phone, name, extra = parse_field_data(data.get("field_data"))
    utm = {k: _clip(data.get(k), 200) for k in ("ad_name", "adset_name", "campaign_name") if data.get(k)}
    utm["meta_form_id"] = _clip(data.get("form_id") or ml.form_id, 40)
    try:
        with transaction.atomic():
            lead, _ = _intake(phone=phone, name=name, source=page.source, pipeline=page.pipeline, stage=page.stage,
                              assignee=page.responsible,
                              campaign=utm.get("campaign_name", ""), utm=utm)
            log_event(lead, EventKind.FORM_SUBMITTED, None, channel="meta", page={"id": page.page_id,
                      "name": page.name}, leadgen_id=ml.leadgen_id, utm=utm, fields=extra)
    except ValidationError as exc:  # noto'g'ri raqam va h.k. — qayta urinish foyda bermaydi
        return _finish(ml, MetaLeadStatus.FAILED, _clip(exc.detail))
    ml.lead = lead
    ml.raw = {**ml.raw, "lead": data}
    return _finish(ml, MetaLeadStatus.DONE, "")


def _finish(ml: MetaLead, status: str, error: str) -> MetaLead:
    ml.status, ml.error, ml.processed_at = status, error[:300], timezone.now()
    ml.save(update_fields=["status", "error", "processed_at", "lead", "raw"])
    return ml


# ---------- Telegram bot (xodimni ulash) ----------

REPORT_BUTTON = "📊 Hisobot olish"
NOT_LINKED = ("Bot hali CRM hisobingizga ulanmagan.\n"
              "Ulash: crm.savdoapp.uz → yuqoridagi qo'ng'iroqcha (bildirishnomalar) → "
              "«Telegram'ga ulash» → botda Start.")
ROP_KEYBOARD = {"keyboard": [[{"text": REPORT_BUTTON}]], "resize_keyboard": True, "is_persistent": True}


def _report_reply(chat_id: str) -> tuple[str, dict | None]:
    """'Hisobot olish' tugmasi: faqat botga ulangan ROP bugungi xodimlar hisobotini oladi."""
    from apps.dashboard.services import daily_report_text

    user = User.objects.filter(telegram_chat_id=chat_id, is_active=True).first()
    if user is None:
        return NOT_LINKED, None
    if user.role != Role.ROP:
        return "Hisobot faqat rahbar (ROP) uchun.", None
    return daily_report_text(), ROP_KEYBOARD


def handle_telegram_update(update: dict) -> None:
    from apps.automation import telegram

    message = update.get("message") or {}
    chat = message.get("chat") or {}
    text = (message.get("text") or "").strip()
    if chat.get("type") != "private" or not chat.get("id"):
        return
    chat_id = str(chat["id"])
    reply, markup = None, None
    if text in (REPORT_BUTTON, "/hisobot"):
        reply, markup = _report_reply(chat_id)
    elif text.startswith("/start"):
        code = text.removeprefix("/start").strip()
        user_id = telegram.read_link_code(code) if code else None
        user = User.objects.filter(pk=user_id, is_active=True).first() if user_id else None
        linked = User.objects.filter(telegram_chat_id=chat_id, is_active=True).first() if not code else None
        if user is not None:
            User.objects.filter(telegram_chat_id=chat_id).exclude(pk=user.pk).update(telegram_chat_id="")
            User.objects.filter(pk=user.pk).update(telegram_chat_id=chat_id)
            reply = f"{user.get_full_name() or user.username}, Uy CRM xabarlari shu yerga keladi."
            if user.role == Role.ROP:
                reply += f"\nIstalgan paytda «{REPORT_BUTTON}» tugmasini bosing."
                markup = ROP_KEYBOARD
        elif linked is not None:
            reply = "Bot ulangan."
            if linked.role == Role.ROP:
                reply += f" Hisobot uchun «{REPORT_BUTTON}» tugmasini bosing."
                markup = ROP_KEYBOARD
        elif code:
            reply = "Havola eskirgan yoki noto'g'ri. CRM'dan yangi havola oling."
        else:
            reply = NOT_LINKED
    elif text == "/stop":
        if User.objects.filter(telegram_chat_id=chat_id).update(telegram_chat_id=""):
            reply, markup = "Xabarlar o'chirildi.", {"remove_keyboard": True}
    kind = "tugma" if text == REPORT_BUTTON else (text.split()[0] if text.startswith("/") else "boshqa")
    log.info("Telegram: %s, ulangan=%s, javob=%s", kind,
             User.objects.filter(telegram_chat_id=chat_id).exists(), (reply or "")[:30].replace("\n", " "))
    if reply and telegram.enabled():
        try:
            telegram.send_message(chat_id, reply, markup)
        except telegram.TelegramError:
            log.warning("Telegram javobini yuborib bo'lmadi")
