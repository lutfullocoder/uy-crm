"""onlinePBX API mijozi (faqat kartadan qo'ng'iroq uchun kerak).

API v2: avval `auth.json` ga API kalit yuborib vaqtinchalik kalit olinadi, keyin har so'rovda
`x-pbx-authentication: <key_id>:<key>` sarlavhasi. Kalit keshda saqlanadi, 401 bo'lsa yangilanadi.
Maydon nomlarini haqiqiy akkauntda bir marta tekshirib olish kerak (README).
"""
import json
import logging
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings
from django.core.cache import cache

log = logging.getLogger(__name__)
CACHE_KEY = "onlinepbx:auth"
TIMEOUT = 10


class PbxError(Exception):
    pass


def enabled() -> bool:
    return bool(settings.ONLINEPBX_DOMAIN and settings.ONLINEPBX_API_KEY)


def _url(path: str) -> str:
    return f"https://api2.onlinepbx.ru/{settings.ONLINEPBX_DOMAIN}/{path}"


def api_call(path: str, data: dict, headers: dict | None = None) -> dict:
    """Bitta HTTP so'rov. Testlarda shu funksiya almashtiriladi."""
    body = urllib.parse.urlencode(data).encode()
    req = urllib.request.Request(_url(path), data=body, method="POST", headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:  # noqa: S310 — manzil sozlamadan
            return json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as exc:
        if exc.code == 401:
            return {"status": "0", "isNotAuth": True}
        raise PbxError(f"onlinePBX HTTP {exc.code}") from exc
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        raise PbxError(f"onlinePBX bilan aloqa yo'q: {exc}") from exc


def _auth(force: bool = False) -> str:
    token = None if force else cache.get(CACHE_KEY)
    if token:
        return token
    resp = api_call("auth.json", {"auth_key": settings.ONLINEPBX_API_KEY})
    data = resp.get("data") or {}
    if str(resp.get("status")) != "1" or not data.get("key"):
        raise PbxError("onlinePBX API kaliti qabul qilinmadi")
    token = f"{data['key_id']}:{data['key']}"
    cache.set(CACHE_KEY, token, 60 * 60 * 24)
    return token


def request(path: str, data: dict) -> dict:
    if not enabled():
        raise PbxError("onlinePBX sozlanmagan (ONLINEPBX_DOMAIN, ONLINEPBX_API_KEY)")
    for attempt in range(2):
        resp = api_call(path, data, {"x-pbx-authentication": _auth(force=attempt > 0)})
        if resp.get("isNotAuth"):
            continue
        if str(resp.get("status")) != "1":
            raise PbxError(str(resp.get("comment") or resp.get("errorCode") or "onlinePBX xatosi"))
        return resp
    raise PbxError("onlinePBX avtorizatsiyadan o'tmadi")


def call_now(extension: str, phone: str) -> dict:
    """Avval xodimning telefoni (ichki raqam) jiringlaydi, u ko'targach mijozga ulanadi."""
    return request("call/now.json", {"from": extension, "to": phone.lstrip("+")})
