import hashlib
import hmac
import json
import logging
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import Role, User
from apps.crm.models import EventKind, Lead
from apps.crm.services import intake_lead, log_event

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

def submit_form(form: LeadForm, data: dict) -> Lead:
    utm = {k: _clip(data[k], 200) for k in UTM_KEYS if data.get(k)}
    extra = {}
    for key, value in (data.get("fields") or {}).items() if isinstance(data.get("fields"), dict) else []:
        if len(extra) >= MAX_EXTRA_FIELDS:
            break
        extra[_clip(key, 60)] = _clip(value, 500)
    with transaction.atomic():
        lead, _ = _intake(phone=_clip(data.get("phone"), 200), name=_clip(data.get("name"), 150),
                          source=form.source, pipeline=form.pipeline, campaign=utm.get("utm_campaign", ""), utm=utm)
        log_event(lead, EventKind.FORM_SUBMITTED, None, channel="site", form={"id": form.id, "name": form.name},
                  page_url=_clip(data.get("page_url"), 500), comment=_clip(data.get("comment"), 2000),
                  utm=utm, fields=extra)
        LeadForm.objects.filter(pk=form.pk).update(submissions=F("submissions") + 1,
                                                   last_submission_at=timezone.now())
    return lead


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
            lead, _ = _intake(phone=phone, name=name, source=page.source, pipeline=page.pipeline,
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
