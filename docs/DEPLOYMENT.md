# Uy CRM — productionga chiqarish

**Holat:** loyiha hali productionda emas. Hozirgi `docker-compose.yml` va `Dockerfile` — lokal dev uchun
(`runserver`, `DJANGO_DEBUG=1`, oddiy baza paroli). Quyidagi ro'yxat bajarilmaguncha haqiqiy mijoz ma'lumoti kiritilmasin.

## 1. Kerakli qarorlar (❓)

- **Server joyi** — O'zbekiston fuqarolarining shaxsiy ma'lumotlari (pasport, telefon) mamlakat ichida saqlanishi
  talab qilinishi mumkin. Yurist bilan tekshirilsin.
- Domen (masalan `crm.<kompaniya>.uz`) va SSL.
- Zaxira qayerda saqlanadi va necha kun.

## 2. Infratuzilma

```
Internet ─► nginx (HTTPS, frontend dist/ statik, /api va /admin → gunicorn, /media yopiq)
                └─► gunicorn (config.wsgi, 3–4 worker) ─► PostgreSQL 16 (alohida, zaxira bilan)
            Celery worker + beat ─► Redis 7
            Fayllar ─► S3 turidagi saqlash (yopiq bucket)
```

Minimal server: 2 vCPU, 4 GB RAM, 40 GB SSD (bitta mashinada hammasi, ~20 xodim uchun yetarli).

## 3. Chiqarishdan oldingi ro'yxat

### Konfiguratsiya
- [ ] `DJANGO_DEBUG=0`, kuchli `DJANGO_SECRET_KEY` (DEBUG o'chiq bo'lsa kalitsiz ishga tushmaydi).
- [ ] `DJANGO_ALLOWED_HOSTS` — faqat domen.
- [ ] `SECURE_SSL_REDIRECT`, `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`, `SECURE_HSTS_SECONDS`,
      `SECURE_PROXY_SSL_HEADER`, `CSRF_TRUSTED_ORIGINS` — settings'ga muhitdan o'qiladigan qilib qo'shish.
- [ ] `STATIC_ROOT` + `collectstatic` (admin uchun).
- [ ] Production `Dockerfile`: `requirements.txt` (dev emas), `gunicorn config.wsgi -w 4`, migratsiya alohida qadamda.
- [ ] Baza: alohida foydalanuvchi va kuchli parol, tashqariga port ochilmasin. Redis ham faqat ichki tarmoqda.
- [ ] JWT muddatlari: `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS` (sukut 60 daqiqa / 7 kun).

### Xavfsizlik
- [ ] Meta sahifa tokenini bazada shifrlash (hozir ochiq).
- [ ] Pasport ma'lumotlarini (shartnomadagi `client_passport` va boshqalar) shifrlash yoki kirishni audit qilish.
- [ ] ROP uchun 2FA; login urinishlarini cheklash (throttle).
- [ ] `/admin/` ni IP bo'yicha cheklash yoki o'chirish.
- [ ] Fayllar faqat ruxsatli endpointlar orqali (nginx `/media` ni tashqariga bermasin).
- [ ] Sayt formasi uchun CORS faqat `integrations/forms/*/submit/` da ochiq — boshqa endpointlarga CORS qo'shmang.
- [ ] `security-reviewer` (yoki `/security-review`) bilan to'liq tekshiruv.

### Integratsiyalar
- [ ] Telegram: bot yaratish, `setWebhook` (`secret_token` bilan).
- [ ] Meta: ilova, `META_APP_SECRET`, webhook obunasi (`leadgen`), sahifa tokenlari.
- [ ] onlinePBX: API kaliti, webhook manzili; **maydon nomlarini haqiqiy qo'ng'iroq bilan tekshirish**
      (`backend/README.md` → Telefoniya).
- [ ] Xodimlarga `pbx_extension` va Telegram ulash.

### Operatsion
- [ ] Kunlik `pg_dump` zaxira + haftada bir tiklashni sinash.
- [ ] Sentry (backend va frontend xatolari).
- [ ] Uptime monitoring (`/api/schema/` yoki alohida health endpoint).
- [ ] Celery: worker va beat avtomatik qayta ishga tushadi (`restart: unless-stopped`).
- [ ] Loglar aylanishi (log rotation).
- [ ] CI (GitHub Actions): pytest, migratsiya tekshiruvi, sxema tekshiruvi, frontend lint/build.

### Ma'lumot
- [ ] `seed_defaults` (`--demo` siz!) — voronka, maydonlar, ro'yxatlar.
- [ ] ROP hisobini yaratish, xodimlarni kiritish.
- [ ] Uylarni Excel shablon orqali import (`realty/import-template` → `realty/import`, avval `dry_run`).
- [ ] Eski CRM/Excel'dan lidlar importi kerak bo'lsa — alohida skript (hozir yo'q).

## Muhit o'zgaruvchilari

| O'zgaruvchi | Majburiy | Izoh |
|---|---|---|
| `DATABASE_URL` | ha | `postgres://user:pass@host:5432/db` |
| `DJANGO_SECRET_KEY` | ha (prod) | |
| `DJANGO_DEBUG` | — | prod'da `0` |
| `DJANGO_ALLOWED_HOSTS` | ha | vergul bilan |
| `REDIS_URL` | ha (prod) | bo'lmasa Celery vazifalari so'rov ichida bajariladi |
| `MEDIA_ROOT` | — | lokal fayllar papkasi |
| `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS` | — | 60 / 7 |
| `LEAD_FORM_RATE` | — | sayt formasi limiti, sukut `20/min` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` | Telegram uchun | |
| `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_GRAPH_VERSION` | Meta uchun | versiya sukut `v21.0` |
| `ONLINEPBX_DOMAIN`, `ONLINEPBX_API_KEY`, `ONLINEPBX_WEBHOOK_TOKEN` | telefoniya uchun | |

Hammasi `.env` da yoki server maxfiy saqlagichida. Repoga hech qachon tushmasin.
