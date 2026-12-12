"""Telegram Bot API bilan ishlash. Token faqat muhit o'zgaruvchisida (TELEGRAM_BOT_TOKEN)."""
import json
import logging
import urllib.error
import urllib.request

from django.conf import settings
from django.core import signing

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


def make_link_code(user) -> str:
    return signing.dumps(user.pk, salt=LINK_SALT, compress=True)


def read_link_code(code: str) -> int | None:
    try:
        return signing.loads(code, salt=LINK_SALT, max_age=LINK_MAX_AGE)
    except signing.BadSignature:
        return None


def link_url(user) -> str | None:
    if not settings.TELEGRAM_BOT_USERNAME:
        return None
    return f"https://t.me/{settings.TELEGRAM_BOT_USERNAME}?start={make_link_code(user)}"
