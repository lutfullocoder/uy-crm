# Serverga o'rnatish (docker compose)

Bitta server: Ubuntu 24.04, Docker va `docker compose` plagini. Minimal: 2 vCPU, 4 GB RAM, 40 GB SSD.
Domen (`SERVER_NAME`) server IP'siga yo'naltirilgan, 80 va 443 portlar ochiq. Boshqa port ochilmaydi.

```
nginx (80/443, HTTPS, frontend) ─► api (gunicorn) ─► db (PostgreSQL 16)
                                   worker + beat (Celery) ─► redis
certbot (sertifikatni yangilash) · backup (kunlik pg_dump -> ./backups)
```

## 0. Kichik server (2 GB RAM)

2 GB xotirada ishlaydi, lekin `.env.prod` da `GUNICORN_WORKERS=2`, `CELERY_CONCURRENCY=1` qiling va swap oching:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 1. Birinchi o'rnatish

```bash
git clone <repo> uy-crm && cd uy-crm
cp .env.prod.example .env.prod      # va qiymatlarni to'ldiring (DJANGO_SECRET_KEY, POSTGRES_PASSWORD, domen)
chmod 600 .env.prod
```

Birinchi sertifikat (nginx sertifikatsiz ishga tushmaydi, shuning uchun certbot o'zi 80-portda tinglaydi):

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod run --rm -p 80:80 \
  --entrypoint certbot certbot certonly --standalone -d crm.example.uz \
  --email admin@example.uz --agree-tos --no-eff-email
```

Keyin hammasini ko'tarish (migratsiya `migrate` xizmatida o'zi bajariladi):

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.prod exec api python manage.py seed_defaults
docker compose -f docker-compose.prod.yml --env-file .env.prod exec api python manage.py createsuperuser
```

`seed_defaults` ni **`--demo` siz** ishga tushiring. Superuser'dan keyin ROP hisobini yarating (admin yoki API).

Tekshirish: `https://<domen>/api/health/` → `{"ok": true, "db": true, "cache": true}`.
Uptime monitoringni shu manzilga ulang (200 — yaxshi, 503 — baza yoki Redis ishlamayapti).

## 2. Yangilash

```bash
git pull
docker compose --env-file .env.prod up -d --build   # -f SIZ: server Caddy ortida (COMPOSE_FILE .env.prod da)
```

`migrate` xizmati har safar migratsiya va `collectstatic` ni bajaradi, `api`/`worker`/`beat` undan keyin ko'tariladi.
Migratsiya xato bersa, api eski versiyada qoladi: `docker compose ... logs migrate`.

## 3. Zaxira

`backup` xizmati har 24 soatda `./backups/uycrm-YYYYMMDD-HHMMSS.dump` yaratadi va `BACKUP_KEEP_DAYS` (14)
kundan eskisini o'chiradi. **Bu fayllar shu serverda turadi** — server yo'qolsa, zaxira ham yo'qoladi.
Ularni har kuni boshqa joyga ko'chiring (masalan `rclone` yoki `rsync` cron bilan). Fayllar (`media` volume)
ham zaxiralanishi kerak: `docker run --rm -v uy-crm_media:/m -v $PWD/backups:/b alpine tar czf /b/media.tgz -C /m .`

### Tiklash

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod stop api worker beat
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T db \
  pg_restore --clean --if-exists --no-owner -U uycrm -d uycrm < backups/uycrm-YYYYMMDD-HHMMSS.dump
docker compose -f docker-compose.prod.yml --env-file .env.prod start api worker beat
```

### Haftalik tiklash sinovi

Zaxira ishlashini haftada bir marta alohida bazaga tiklab tekshiring:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec db createdb -U uycrm restore_test
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T db \
  pg_restore --no-owner -U uycrm -d restore_test < "$(ls -t backups/*.dump | head -1)"
docker compose -f docker-compose.prod.yml --env-file .env.prod exec db \
  psql -U uycrm -d restore_test -c "select count(*) from crm_lead"
docker compose -f docker-compose.prod.yml --env-file .env.prod exec db dropdb -U uycrm restore_test
```

## 4. Loglar

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod logs -f api worker
```

Har xizmat logi 5 × 20 MB bilan cheklangan (eskisi o'chadi).

## 5. Frontend Vercel'da bo'lsa

Frontend `frontend/vercel.json` bilan Vercel'ga yuklanadi (loyiha: `uy-crm`). Backend shu serverda qoladi.
Server domeni tayyor bo'lgach `frontend/vercel.json` dagi `rewrites` boshiga qo'shing:

```json
{ "source": "/api/:path*", "destination": "https://<backend-domen>/api/:path*" }
```

Shunda brauzer faqat Vercel domeniga murojaat qiladi (CORS kerak emas). Backend `.env.prod` da
`DJANGO_NUM_PROXIES=2` (Vercel + nginx) va `DJANGO_CSRF_TRUSTED_ORIGINS` ga Vercel domeni ham yoziladi.

## 6. Yana bir kompaniya shu serverda

`deploy/new-company.sh <nom> <domen> <soha>` — alohida baza va stack, asosiy kompaniyaga tegmaydi.
Batafsil: [docs/MULTI_COMPANY.md](../docs/MULTI_COMPANY.md). Umumiy proksi (Caddy) ga o'tish: [docs/PROXY_PLAN.md](../docs/PROXY_PLAN.md).

## 7. Xavfsizlik eslatmalari

- `/media/` nginx orqali berilmaydi — fayllar faqat ruxsat tekshiradigan API orqali.
- `/admin/` kerak bo'lmasa `DJANGO_ADMIN=0`. API hujjati (`/api/docs/`) sukut bo'yicha faqat kirgan foydalanuvchiga.
- Login: bitta IP'dan `LOGIN_IP_RATE` (10/daqiqa), bitta login uchun `LOGIN_USER_RATE` (20/soat).
- Qolgan ishlar (S3, shifrlash, 2FA, audit, Sentry) — [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md).
