# 5-bosqich: umumiy proksi (Caddy) va ikkinchi kompaniya domeni — reja

**Holat:** 1- va 2-qadam serverda **bajarildi** (22.12.2026, uzilish ~12 soniya). 3-qadam (Vercel) qoldi.
Sertifikat kutilmasligi uchun eski certbot sertifikati Caddy volume'iga oldindan ko'chirildi. Qaytarish uchun env nusxasi:
serverda `.env.prod.bak-proksi-20261222`.
Quyidagi qadamlarni server egasi o'zi bajaradi; asosiy kompaniyaga tegadigan qadamlar ⚠️ bilan belgilangan.

## Nega kerak

Hozir serverda 80/443 portlarni asosiy kompaniyaning nginx'i (`api.savdoapp.uz`, certbot sertifikati) egallagan.
Ikkinchi kompaniya (`uycrm-api.savdoapp.uz`) ham 443 da ochilishi kerak, lekin bitta portni ikki dastur egallay
olmaydi. Yechim: 80/443 ni bitta umumiy proksi (Caddy) oladi va domen bo'yicha har kompaniyaning nginx'iga
yo'naltiradi. Sertifikatlarni Caddy o'zi oladi va yangilaydi.

```
Hozir:     internet ─► nginx (asosiy, 80/443, TLS) ─► api
Keyin:     internet ─► Caddy (80/443, TLS) ─┬─► main-web  (asosiy nginx, HTTP) ─► api
                                             └─► uycrm-web (yangi nginx, HTTP)   ─► api
```

Har stack'ning nginx'i joyida qoladi (statik fayllar, `/media` yopiq, 25 MB cheklov, xavfsizlik sarlavhalari) —
faqat TLS'siz rejimga o'tadi (`deploy/nginx/nginx.proxy.conf.template`). Ma'lumot, baza va volume'larga tegilmaydi.

## 0. Boshlashdan oldin aniqlash kerak

1. **Bu server savdoapp serveri bilan bir xilmi?** savdoapp'da Caddy to'g'ridan-to'g'ri serverga o'rnatilgan
   (`savdoapp/deploy/Caddyfile`, hamma domenni qabul qiladi). Agar bir server bo'lsa, bu reja to'g'ri kelmaydi —
   uy-crm domenlarini o'sha Caddy'ga qo'shish kerak bo'ladi (alohida reja). Tekshirish: serverda
   `systemctl is-active caddy` va `ss -ltnp | grep -E ':80 |:443 '` — 443 ni docker (nginx) egallagan bo'lsa, bu reja.
2. `docker compose version` — **2.24 yoki yangiroq** (`!reset` uchun).
3. DNS: `uycrm-api.savdoapp.uz` va `uycrm.savdoapp.uz` yozuvlari (2-qadamgacha tayyor bo'lishi kerak).
4. Sertifikat ogohlantirishlari uchun email (Let's Encrypt).

## 1. Yangi kompaniyani ko'tarish (asosiy kompaniyaga ta'sir yo'q)

```bash
cd ~/uy-crm && git pull
deploy/new-company.sh uycrm uycrm-api.savdoapp.uz uy
```

Stack ko'tariladi, ROP yaratiladi, `deploy/proxy/sites/uycrm.caddy` yoziladi. Caddy hali yo'q — domen ochilmaydi,
bu normal. Tekshirish: `curl -H 'Host: uycrm-api.savdoapp.uz' http://127.0.0.1:8101/api/health/`.

Shu bosqichda to'xtash mumkin — asosiy kompaniya avvalgidek ishlaydi.

## 2. ⚠️ Asosiy kompaniyani Caddy ortiga o'tkazish (bir necha soniya uzilish)

Ishdan tashqari vaqtda qiling. Uzilish — nginx to'xtagandan Caddy sertifikat olguncha (odatda 10–30 soniya).

```bash
cd ~/uy-crm
# a) Zaxira (ehtiyot uchun; bu qadam ma'lumotga tegmaydi)
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T db pg_dump -U uycrm -Fc uycrm > ~/oldin-proxy.dump

# b) Caddy sozlamasi
printf 'ACME_EMAIL=%s\n' 'sizning@email' > deploy/proxy/.env
printf 'api.savdoapp.uz {\n\tencode zstd gzip\n\treverse_proxy main-web:80\n}\n' > deploy/proxy/sites/main.caddy

# c) .env.prod ga ikki qator: compose fayllari va proksi soni (Vercel + Caddy + nginx)
#    DJANGO_NUM_PROXIES avval 2 bo'lsa — 3 qiling (qator bor bo'lsa o'zgartiring, yo'q bo'lsa qo'shing)
echo 'COMPOSE_FILE=docker-compose.prod.yml:docker-compose.proxy.yml' >> .env.prod
echo 'DJANGO_NUM_PROXIES=3' >> .env.prod

# d) Ko'chish: nginx 80/443 ni bo'shatadi, darhol Caddy oladi
docker network inspect savdo-proxy >/dev/null 2>&1 || docker network create savdo-proxy
docker compose --env-file .env.prod up -d --build      # -f YO'Q: COMPOSE_FILE ishlaydi
(cd deploy/proxy && docker compose --env-file .env up -d)
```

**Tekshirish** (darhol):

```bash
curl -s https://api.savdoapp.uz/api/health/          # {"ok": true, ...}
curl -s https://uycrm-api.savdoapp.uz/api/health/    # yangi kompaniya
(cd deploy/proxy && docker compose logs --tail 50 caddy)   # "certificate obtained successfully"
```

Keyin `crm.savdoapp.uz` ga kirib, lidlar ochilishini ko'ring.

### Qaytarish (biror narsa ishlamasa — 1 daqiqada)

```bash
cd ~/uy-crm
(cd deploy/proxy && docker compose down)                     # 80/443 bo'shaydi
sed -i '/^COMPOSE_FILE=/d' .env.prod                          # DJANGO_NUM_PROXIES ni ham avvalgisiga qaytaring
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d   # eski nginx, eski sertifikat
```

Eski certbot sertifikati `letsencrypt` volume'ida turibdi — qaytarishda o'zi ishlatiladi.

### Ko'chishdan keyin o'zgaradigan narsa

- Asosiy kompaniyani yangilash: `git pull && docker compose --env-file .env.prod up -d --build` (**`-f` siz**).
  Eski buyruq (`-f docker-compose.prod.yml`) bilan ishga tushirilsa nginx proksidan chiqib qoladi va
  `api.savdoapp.uz` 502 beradi — to'g'ri buyruqni qayta ishga tushirish kifoya.
- certbot ishlamaydi — sertifikatlarni Caddy yangilaydi (`savdo-proxy_caddy-data` volume'ini o'chirmang).

## 3. ⚠️ Frontend domeni (Vercel) — `crm.savdoapp.uz` ham qayta deploy bo'ladi

1. Vercel → `uy-crm` loyihasi → Settings → Domains: `uycrm.savdoapp.uz` qo'shing (DNS — Vercel aytgan CNAME).
2. `frontend/vercel.json` dagi `rewrites` boshiga (mavjud `/api/(.*)` qoidasidan **oldin**):

   ```json
   {
     "source": "/api/(.*)",
     "has": [{ "type": "host", "value": "uycrm.savdoapp.uz" }],
     "destination": "https://uycrm-api.savdoapp.uz/api/$1"
   }
   ```

   Bu qoida faqat `uycrm.savdoapp.uz` ga ta'sir qiladi; `crm.savdoapp.uz` keyingi (eski) qoida bilan ishlaydi.
   `main` ga push qilinsa Vercel production'ni qayta yig'adi — shuning uchun bu ham ruxsat bilan.
3. `.env.uycrm` da `DJANGO_CSRF_TRUSTED_ORIGINS=https://uycrm-api.savdoapp.uz,https://uycrm.savdoapp.uz`,
   keyin `deploy/new-company.sh uycrm uycrm-api.savdoapp.uz uy` (qayta ishga tushirish xavfsiz).
4. Tekshirish: `https://uycrm.savdoapp.uz` → ROP logini bilan kirish.

## Lokal sinov natijasi (17.12.2026)

Docker'da Caddy + `sinov` kompaniyasi (`sinov.localhost`, Caddy ichki sertifikati bilan):
- `new-company.sh` saytni yozdi va ishlab turgan Caddy'ni o'zi qayta o'qitdi;
- HTTPS orqali: `/api/health/` 200, frontend 200, admin statik 200, `/media/` 404, ROP login 200;
- HTTP → HTTPS 308; HSTS, `X-Frame-Options` bir martadan;
- Django so'rovni HTTPS deb biladi (refererisiz admin POST 403 — faqat HTTPS rejimida shunday);
- X-Forwarded-For zanjiri to'g'ri: `NUM_PROXIES=3` bilan mijoz IP'si olinadi;
- asosiy stack'ning `docker compose config` natijasi overridesiz — avvalgisi bilan bir xil; override bilan
  farqi faqat: nginx portlari yo'q, proksi shabloni, `main-web` nomi, certbot o'chiq.
