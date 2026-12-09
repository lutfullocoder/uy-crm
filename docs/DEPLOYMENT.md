# Uy CRM — productionga chiqarish

**Holat:** production to'plami tayyor — `docker-compose.prod.yml` (nginx + HTTPS, gunicorn, Celery, kunlik zaxira),
o'rnatish qo'llanmasi [deploy/README.md](../deploy/README.md). Lokal sinovda butun to'plam ko'tarildi (self-signed
sertifikat bilan). `docker-compose.yml` va `Dockerfile` — faqat lokal dev uchun.
Quyidagi ❗ bandlar (shifrlash, 2FA, S3) bajarilmaguncha haqiqiy pasport ma'lumoti kiritilmasin.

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
- [x] `DJANGO_DEBUG=0`, kuchli `DJANGO_SECRET_KEY` (DEBUG o'chiq bo'lsa kalitsiz ishga tushmaydi) — `.env.prod`.
- [x] `DJANGO_ALLOWED_HOSTS` — faqat domen.
- [x] Proksi ortida HTTPS: `SECURE_PROXY_SSL_HEADER`, secure cookie'lar, HSTS (1 yil), `CSRF_TRUSTED_ORIGINS`,
      nosniff, `X-Frame-Options: DENY`. `manage.py check --deploy` da faqat W008 (redirect nginx'da) qoladi.
- [x] `collectstatic` — `migrate` xizmatida, nginx `/static/` ni beradi.
- [x] `backend/Dockerfile.prod`: `requirements.txt`, gunicorn (`GUNICORN_WORKERS`), root emas, healthcheck.
      Migratsiya alohida `migrate` xizmatida.
- [x] Baza va Redis tashqariga port ochmaydi; baza paroli `.env.prod` da.
- [x] JWT muddatlari: `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS` (sukut 60 daqiqa / 7 kun).

### Xavfsizlik
- [ ] ❗ Meta sahifa tokenini bazada shifrlash (hozir ochiq).
- [ ] ❗ Pasport ma'lumotlarini (shartnomadagi `client_passport` va boshqalar) shifrlash yoki kirishni audit qilish.
- [ ] ❗ ROP uchun 2FA.
- [x] Login urinishlarini cheklash: IP bo'yicha `LOGIN_IP_RATE` (10/min), login bo'yicha `LOGIN_USER_RATE` (20/soat);
      hisob Redis'da (gunicorn ishchilari orasida umumiy).
- [x] `/admin/` ni o'chirish mumkin (`DJANGO_ADMIN=0`); IP bo'yicha cheklash — nginx shablonidagi izoh.
      API hujjati (`/api/docs/`) prod'da faqat kirgan foydalanuvchiga (`DJANGO_API_DOCS`).
- [x] nginx `/media/` ni bermaydi (404) — fayllar faqat ruxsatli endpointlar orqali.
- [ ] ❗ Fayllarni S3 turidagi yopiq saqlashga ko'chirish (hozir `media` volume, zaxirasi qo'lda).
- [ ] Sayt formasi uchun CORS faqat `integrations/forms/*/submit/` da ochiq — boshqa endpointlarga CORS qo'shmang.
- [ ] `security-reviewer` (yoki `/security-review`) bilan to'liq tekshiruv.

### Integratsiyalar
- [ ] Telegram: bot yaratish, `setWebhook` (`secret_token` bilan).
- [ ] Meta: ilova, `META_APP_SECRET`, webhook obunasi (`leadgen`), sahifa tokenlari.
- [ ] onlinePBX: API kaliti, webhook manzili; **maydon nomlarini haqiqiy qo'ng'iroq bilan tekshirish**
      (`backend/README.md` → Telefoniya).
- [ ] Xodimlarga `pbx_extension` va Telegram ulash.

### Operatsion
- [x] Kunlik `pg_dump` zaxira (`backup` xizmati, 14 kun) + tiklash va haftalik sinov buyruqlari — deploy/README.md.
- [ ] Zaxirani serverdan tashqariga ko'chirish (qayerga — ❓ mijoz bilan).
- [ ] Sentry (backend va frontend xatolari).
- [x] Health endpoint: `GET /api/health/` (baza + Redis, 200/503) — uptime monitoringni shunga ulang.
- [x] Celery worker va beat: `restart: unless-stopped`.
- [x] Loglar aylanishi: har xizmat 5 × 20 MB.
- [x] CI (`.github/workflows/ci.yml`): ruff, migratsiya, sxema, pytest; frontend lint/build.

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
| `REDIS_URL` | ha (prod) | bo'lmasa Celery vazifalari so'rov ichida bajariladi va login limiti ishchilar orasida umumiy emas |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | ha (prod) | `https://crm.example.uz` |
| `DJANGO_BEHIND_PROXY` | — | sukut prod'da `1` (nginx `X-Forwarded-Proto` ga ishoniladi) |
| `DJANGO_NUM_PROXIES` | — | mijoz IP'sini aniqlash uchun proksilar soni, prod'da `1` |
| `DJANGO_SSL_REDIRECT` | — | sukut `0` (redirect nginx'da) |
| `DJANGO_HSTS_SECONDS`, `DJANGO_HSTS_SUBDOMAINS` | — | prod'da 1 yil / `0` |
| `DJANGO_ADMIN` | — | `0` — `/admin/` o'chadi |
| `DJANGO_API_DOCS` | — | `1` — `/api/docs/` hammaga ochiq (sukut faqat DEBUG'da) |
| `LOGIN_IP_RATE`, `LOGIN_USER_RATE` | — | `10/min`, `20/hour` |
| `GUNICORN_WORKERS`, `LOG_LEVEL` | — | `4`, `INFO` |
| `SERVER_NAME` | ha (compose) | nginx va sertifikat domeni |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | ha (compose) | `DATABASE_URL` shulardan yig'iladi |
| `BACKUP_KEEP_DAYS` | — | `14` |
| `MEDIA_ROOT` | — | lokal fayllar papkasi |
| `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS` | — | 60 / 7 |
| `LEAD_FORM_RATE` | — | sayt formasi limiti, sukut `20/min` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` | Telegram uchun | |
| `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_GRAPH_VERSION` | Meta uchun | versiya sukut `v21.0` |
| `ONLINEPBX_DOMAIN`, `ONLINEPBX_API_KEY`, `ONLINEPBX_WEBHOOK_TOKEN` | telefoniya uchun | |

Hammasi `.env.prod` da (namuna: `.env.prod.example`) yoki server maxfiy saqlagichida. Repoga hech qachon tushmasin.
