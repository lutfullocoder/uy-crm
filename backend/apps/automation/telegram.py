"""Telegram Bot API bilan ishlash. Token faqat muhit o'zgaruvchisida (TELEGRAM_BOT_TOKEN)."""
import json
import logging
import time
import urllib.error
import urllib.request

from django.conf import settings
from django.utils.crypto import constant_time_compare, salted_hmac
from django.utils.http import base36_to_int, int_to_base36 as base36

log = logging.getLogger(__name__)
LINK_SALT = "telegram-link"
LINK_MAX_AGE = 24 * 3600


class TelegramError(Exception):
    pass


def enabled() -> bool:
    return bool(settings.TELEGRAM_BOT_TOKEN)


def api_call(method: str, payload: dict, timeout: int = 10) -> dict:
    """Testlarda shu funksiya almashtiriladi — tashqariga so'rov ketmaydi."""
    url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/{method}"
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 — URL o'zimizniki
            data = json.loads(resp.read())
    except urllib.error.HTTPError as exc:
        body = exc.read().decode(errors="replace")[:200]
        raise TelegramError(f"HTTP {exc.code}: {body}") from None
    except (urllib.error.URLError, TimeoutError) as exc:
        raise TelegramError(str(exc)) from None
    if not data.get("ok"):
        raise TelegramError(str(data.get("description", "Noma'lum xato"))[:200])
    return data


def split_text(text: str, limit: int = 4000) -> list[str]:
    """Telegram bitta xabarga ~4096 belgi oladi: uzun matn qatorlar bo'yicha bo'laklarga bo'linadi."""
    parts, cur = [], ""
    for line in text.split("\n"):
        while len(line) > limit:
            if cur:
                parts.append(cur)
                cur = ""
            parts.append(line[:limit])
            line = line[limit:]
        if cur and len(cur) + 1 + len(line) > limit:
            parts.append(cur)
            cur = line
        else:
            cur = f"{cur}\n{line}" if cur else line
    if cur:
        parts.append(cur)
    return parts or [""]


def send_message(chat_id: str, text: str, reply_markup: dict | None = None) -> None:
    """reply_markup (tugmalar) oxirgi bo'lakka qo'shiladi."""
    parts = split_text(text)
    for i, part in enumerate(parts):
        payload = {"chat_id": chat_id, "text": part, "disable_web_page_preview": True}
        if reply_markup and i == len(parts) - 1:
            payload["reply_markup"] = reply_markup
        api_call("sendMessage", payload)


def _link_sig(payload: str) -> str:
    return salted_hmac(LINK_SALT, payload).hexdigest()[:24]


def make_link_code(user) -> str:
    """Telegram /start parametri faqat A-Z a-z 0-9 _ - va 64 belgigacha bo'ladi: id, vaqt va imzo shu harflarda."""
    payload = f"{base36(user.pk)}_{base36(int(time.time()))}"
    return f"{payload}_{_link_sig(payload)}"


def read_link_code(code: str) -> int | None:
    parts = code.split("_")
    if len(parts) != 3:
        return None
    payload = f"{parts[0]}_{parts[1]}"
    if not constant_time_compare(parts[2], _link_sig(payload)):
        return None
    try:
        pk, ts = base36_to_int(parts[0]), base36_to_int(parts[1])
    except ValueError:
        return None
    return pk if 0 <= time.time() - ts <= LINK_MAX_AGE else None


def link_url(user) -> str | None:
    if not settings.TELEGRAM_BOT_USERNAME:
        return None
    return f"https://t.me/{settings.TELEGRAM_BOT_USERNAME}?start={make_link_code(user)}"
