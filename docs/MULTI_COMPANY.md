# Bir serverda bir nechta kompaniya

Har kompaniya (uy, kurs, savdo) — **alohida** docker compose loyihasi: o'z bazasi, Redis, api, worker, beat va
zaxirasi. Kod bitta (shu repo). Ma'lumot kompaniyalar orasida hech qachon aralashmaydi (B12).

```
                    ┌─ asosiy kompaniya (docker-compose.prod.yml, .env.prod) — nginx 80/443, api.savdoapp.uz
server ─────────────┤
                    └─ <nom> (prod.yml + company.yml, .env.<nom>) — api 127.0.0.1:<port>, savdo-proxy: <nom>-api
```

## Yangi kompaniya ochish

Serverda, repo papkasida (asosiy kompaniya qaysi papkada bo'lsa):

```bash
git pull
deploy/new-company.sh uycrm uycrm-api.savdoapp.uz uy
```

Skript:

1. `.env.uycrm` yaratadi — Django kaliti va baza paroli tasodifiy, faqat shu faylda (`chmod 600`, gitda yo'q).
   Port 8101 dan boshlab bo'shi olinadi. Telegram, Meta, OnlinePBX kalitlari bo'sh — kerak bo'lsa faylga qo'shib
   skriptni qayta ishga tushiring.
2. `savdo-proxy` docker tarmog'ini yaratadi (bo'lmasa) va stack'ni ko'taradi (migratsiya o'zi bajariladi).
3. Baza bo'sh bo'lsa `setup_company`: soha shabloni (voronka, etaplar, maydonlar, ro'yxatlar, Ko'chmas mulk
   moduli) va birinchi ROP. Login va ism so'raladi, parol ekranda ko'rinmaydi va hech qayerga yozilmaydi.

Skriptni qayta ishga tushirish xavfsiz: `.env.<nom>` bor bo'lsa qayta ishlatiladi, baza tayyor bo'lsa
`setup_company` o'tkazib yuboriladi. Yangilash ham shu: `git pull && deploy/new-company.sh <nom> <domen> <soha>`.

**Asosiy kompaniyaga tegmaydi:** boshqa loyiha nomi (`-p <nom>`), boshqa volume (`<nom>_pgdata`), boshqa image
(`uycrm-api-<nom>`), boshqa env fayl, zaxira `./backups/<nom>/`, 80/443 portlarni olmaydi. Asosiy
`docker-compose.prod.yml` dagi `API_IMAGE`, `APP_ENV_FILE`, `BACKUP_DIR` sukut qiymatlari avvalgidek.

`setup_company` ni qo'lda ham ishlatish mumkin (faqat bo'sh bazada — lid, voronka yoki ROP bo'lsa to'xtaydi):

```bash
docker compose -p uycrm -f docker-compose.prod.yml -f docker-compose.company.yml --env-file .env.uycrm \
  exec api python manage.py setup_company --soha uy --rop rahbar --ism "Ali"
```

## Domen va frontend (5-bosqich, hali qilinmagan)

Stack ko'tarilgach api faqat serverning o'zida ochiq. Tashqariga chiqarish uchun:

- **Backend domeni:** DNS `uycrm-api.savdoapp.uz` → server IP. Umumiy proksi (Caddy) `savdo-proxy` tarmog'ida
  turib domenni `uycrm-api:8000` ga yo'naltiradi va sertifikatni o'zi oladi. Hozir 80/443 ni asosiy kompaniya
  nginx'i egallagan — proksiga o'tish asosiy kompaniyaga ta'sir qiladi, shuning uchun **faqat egasining ruxsati
  bilan** qilinadi.
- **Frontend:** o'sha Vercel loyihasiga `uycrm.savdoapp.uz` domeni qo'shiladi, `frontend/vercel.json` da
  host bo'yicha rewrite: `uycrm.savdoapp.uz/api/*` → `https://uycrm-api.savdoapp.uz/api/*`.
- Backend `.env.<nom>`: `DJANGO_ALLOWED_HOSTS` — backend domeni, `DJANGO_CSRF_TRUSTED_ORIGINS` — frontend
  domeni ham, `DJANGO_NUM_PROXIES=2` (Vercel + proksi).

## Boshqarish

```bash
c() { docker compose -p uycrm -f docker-compose.prod.yml -f docker-compose.company.yml --env-file .env.uycrm "$@"; }
c ps
c logs -f api worker
c exec api python manage.py createsuperuser   # Django admin kerak bo'lsa
```

Zaxirani tiklash va tekshirish — [deploy/README.md](../deploy/README.md) dagi buyruqlar, `c` bilan va
`backups/<nom>/` papkasidan. `POSTGRES_USER`/`POSTGRES_DB` — kompaniya nomi.
