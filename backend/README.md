# Uy CRM — backend

Django 6 + DRF + PostgreSQL. Reja: `../PLAN.md`.

## Ishga tushirish (Docker)

```bash
docker compose up -d --build          # loyiha ildizida
docker compose exec api python manage.py seed_defaults --demo
```

- API: http://localhost:8000/api/
- Swagger: http://localhost:8000/api/docs/
- Admin: http://localhost:8000/admin/ (`python manage.py createsuperuser`)

Demo xodimlar (`--demo`): `rop`, `operator`, `ofis` — parol `demo12345`. Faqat lokal uchun.

## Lokal (venv)

```bash
docker compose up -d db
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python manage.py migrate && .venv/bin/python manage.py seed_defaults --demo
.venv/bin/python manage.py runserver
.venv/bin/pytest
```

## Modullar

| App | Holat | Endpointlar |
|---|---|---|
| `accounts` | tayyor | `auth/login` (limit: IP bo'yicha `LOGIN_IP_RATE`, login bo'yicha `LOGIN_USER_RATE` → 429), `auth/refresh`, `auth/me`, `users` (+`deactivate`), `teams` |
| `common` | tayyor | `health` — ochiq, baza va Redis holati (200 / 503), uptime monitoring uchun |
| `configurator` | tayyor | `config/pipelines` (bir nechta, jamoa bilan), `config/stages` (+`reorder`, `archive`), `config/fields`, `config/references`, `config/tags`, `config/task-types`, `config/settings` |
| `crm` | tayyor | `leads` (+`move`, `history`, `check-phone`, `summary`, `pipeline-counts` (menyudagi voronkalar yonidagi ochiq lidlar soni), `bulk` — mas'ul, teg, etap: har lid shartlari alohida tekshiriladi, o'tmaganlari `failed` da; `import-template`, `import` — faqat ROP, Excel, `dry_run`, `pipeline` (lidlar tushadigan voronka, berilmasa birinchisi), bazada/faylda takror raqam o'tkazib yuboriladi, bitta xato — hech narsa saqlanmaydi, taqsimlash ishga tushmaydi), `contacts` (+`phones`; ro'yxatda `leads` — foydalanuvchi ko'ra oladigan lidlari, yangisi birinchi: Mijozlar sahifasi bosilganda shu lid kartasi ochiladi) |
| `activity` | tayyor | `tasks` (+`complete`, `counts`, `bulk` — vazifa har lidning mas'uliga), `notes` (+`revisions`, `file`; `?has_file=true` — kartadagi «Fayllar»), `leads/{id}/feed` |
| `meetings` | tayyor | `meetings` (+`slots`, `arrived`, `no-show`, `reschedule`, `cancel`), `work-schedules`, `days-off` |
| `realty` | tayyor | `realty/projects`, `realty/buildings` (+`chessboard`), `realty/entrances`, `realty/apartments` (+`installment`, `layout`), `realty/bookings` (+`extend`, `cancel`, `approve-cancel`, `reject-cancel`), `realty/sales` (+ bekor qilish), `realty/import`, `realty/import-template` |
| `automation` | tayyor | `notifications` (+`read`, `read-all`, `unread-count`, `telegram-link`), `distribution` |
| `integrations` | tayyor | `integrations/forms` (+`regenerate-token`, ochiq `submit`), `integrations/meta/pages`, `integrations/meta/leads` (+`retry`), `meta/webhook`, `telegram/webhook` |
| `telephony` | tayyor | `telephony/calls` (+`originate`, `recording`), `telephony/onlinepbx/<token>` (webhook) |
| `dashboard` | tayyor | `dashboard`, `dashboard/staff`, `dashboard/plans` |
| `contracts` | tayyor | `contracts` (+`sign`, `generate`, `document`, `schedule`), `payments` (+`approve`, `reject`, `receipt`), `contract-templates` (+`placeholders`, `default`) |
| `reports` | tayyor (Excel, PDF) | `reports/marketing`, `reports/portrait`, `reports/losses`, `reports/finance`, `reports/kpi`, `reports/forecast`, `reports/export`, `reports/leads-export`, `reports/ad-spend`, `reports/exports` |
| SMS, chat, Payme/Click | keyingi | |

## Qoidalar

- Sozlamalardagi hamma narsa soft delete: `DELETE` → `is_active=false`. ROP `?include_inactive=1` bilan ko'radi.
- Etapni o'chirish faqat `POST /config/stages/{id}/archive/ {"move_to": id}` orqali.
- Qo'shimcha maydon qiymatlari `apps.configurator.services.validate_custom_data` orqali tekshiriladi.
- Maydon turlari: matn, uzun matn, son, summa, sana, ro'yxat, ko'p tanlov, ha/yo'q, telefon (tanilsa +998 ga keltiriladi, tanilmasa kiritilgandek saqlanadi),
  havola (http/https), xodim (id), formula. Formula (`formula`: `budget_usd - paid_usd`) xavfsiz hisoblanadi
  (`apps/configurator/formula.py`, eval yo'q): faqat son/summa maydon kodlari, raqamlar, `+ - * / ( )`; bo'sh maydon 0,
  hammasi bo'sh bo'lsa natija bo'sh. Qo'lda yozib bo'lmaydi — har saqlashda qayta hisoblanadi.
- Har maydon uchun rol ruxsati `access`: `{"operator": "edit|view|hidden", "office_manager": ...}`; ROP har doim
  tahrirlaydi. Bo'sh bo'lsa bo'lim bo'yicha sukut: operator bo'limi — ikkala rol tahrirlaydi; ofis bo'limi — operatorga
  yashirin, ofis menejeri tahrirlaydi. `my_access` — joriy foydalanuvchi uchun. Yashirin maydon ro'yxatda, lid
  javobida va lentada ko'rinmaydi; `view` maydoniga yozish — 403. Operator tahrirlay olmaydigan maydon
  `is_required` bo'la olmaydi (DECISIONS T21, T22).
- Arxivlangan (o'chirilgan) maydonning eski qiymatlari va lentadagi tarixi saqlanadi.

## Voronkalar (configurator)

**Yangi kompaniya:** `python manage.py setup_company --soha uy|kurs|umumiy --rop <login> [--ism ...]` — soha
shabloni va birinchi ROP; parol so'raladi, hech qayerga yozilmaydi. Faqat bo'sh bazada (lid, voronka, ROP yo'q).
Serverda `deploy/new-company.sh` chaqiradi — [docs/MULTI_COMPANY.md](../docs/MULTI_COMPANY.md).

Kompaniyada bir nechta voronka bo'lishi mumkin (sotuv yo'nalishlari: masalan, sotuv va ijara). B3 bekor qilindi (B12).

- `POST /config/pipelines/ {name, template?, copy_from?}` (ROP):
  - `template` (`uy|kurs|umumiy`) — shablon etaplari va maydonlari bilan. Shablon maydonlari faqat yangi voronkaga
    bog'lanadi, boshqa voronka va maydonlarga tegilmaydi (`apply_preset` dan farqi);
  - `copy_from` — etaplar, talablar, majburiy maydonlar, maydon bog'lanishlari va jamoa nusxasi;
  - ikkalasi ham yo'q — bo'sh voronka: «Yangi lid» (ochiq), «Sotildi», «Rad etdi».
- `PATCH /config/pipelines/{id}/ {name, members}` — `members` jamoa: faqat faol operatorlar. Jamoa bo'sh bo'lsa
  lid hamma operatorga taqsimlanadi; jamoa bor, lekin hech kim lid olmasa — lid navbatda qoladi (hammaga ketmaydi).
- `DELETE /config/pipelines/{id}/` — nofaol qiladi. Rad etiladi: oxirgi faol voronka, ochiq lidlari bor, faol
  forma yoki Meta sahifasi ulangan.
- Maydon `pipelines` (bo'sh — hamma voronkada). `GET /config/fields/?pipeline=<id>` — shu voronka lidlarida
  ko'rinadiganlar. "Har doim majburiy" maydon faqat o'z voronkasida talab qilinadi; etap boshqa voronka maydonini
  majburiy qila olmaydi (400).
- `POST /leads/{id}/change-pipeline/ {pipeline}` (ROP) — lid yangi voronkaning birinchi ochiq etapiga tushadi;
  mas'ul va ma'lumotlar joyida, etap tarixida «Voronka: A → B». Yopilgan lid ko'chirilmaydi.
- Taqsimlashda yuklama — har voronkaning birinchi ochiq etapidagi ochiq lidlar, hamma voronkalar bo'yicha
  (`automation.services.new_leads_load`). Bir voronkada operator yo'qligi boshqalarini to'xtatmaydi.

- **Integratsiya yo'nalishi:** forma va Meta sahifasida `pipeline`, `stage` (kirish etapi), `responsible` (mas'ul).
  Etap tanlangan voronkaning faol ochiq etapi, mas'ul — faol operator (aks holda 400). Bo'sh: asosiy voronka,
  birinchi etap, jamoa navbati. Mas'ul belgilangan bo'lsa lid darhol unga beriladi (ish vaqtidan tashqarida ham)
  qo'ng'iroq vazifasi va bildirishnoma bilan; u nofaol yoki lid olmaydigan bo'lsa — navbatga. Etap keyin
  arxivlansa — birinchi etap. Qaytgan raqam o'z voronkasi va mas'ulida qoladi (B12).

- **Google Sheets:** forma `channel=sheets` + `field_map` ({ustun sarlavhasi: phone|name|comment|telegram|utm_*|
  page_url|cf:<kod>|skip}; telefon ustuni majburiy, sarlavha katta-kichik harfsiz solishtiriladi).
  `POST /integrations/forms/<token>/rows/ {rows: [{row: {ustun: qiymat}, external_id}]}` — 100 tagacha qator,
  javobda har qator: `ok | duplicate | error`. `external_id` (jadval:varaq:qator) takror kelsa qayta ishlanmaydi.
  `cf:` ustunlar lid kartasidagi bo'sh maydonga yoziladi, noto'g'ri qiymat o'tkazib yuboriladi; moslanmagan
  ustunlar lentada. Throttle `LEAD_FORM_ROWS_RATE` (sukut 30/min). Apps Script matni frontendda
  (`lib/sheets.ts`): har 5 daqiqada va Google Form javobida yangi qatorlarni yuboradi.

## Lidlar (crm)

- Telefon `+998XXXXXXXXX` ko'rinishiga keltiriladi va yagona. Format talab qilinmaydi (`clean_phone`): tanilmagan
  raqam yoki matn (import, qo'lda) bo'sh joylari tekislanib kiritilgandek saqlanadi (64 belgigacha), faqat bo'sh rad etiladi.
  Sayt formasi ham shunday (B13): tanilmagan raqamli lid "Raqamni tekshiring" tegi bilan tushadi. Raqam qayta tushsa yangi lid ochilmaydi:
  eski lidga "Qaytgan" belgisi qo'yiladi, yo'qotilgan bo'lsa voronka boshiga qaytadi.
- Etap faqat `POST /leads/{id}/move/` orqali o'zgaradi. Majburiy maydonlar shu so'rovda yuboriladi;
  yetishmasa 400 va hech narsa saqlanmaydi. Xodim ko'rmaydigan (ofis) maydon yetishmasa, `detail` da kim o'tkazishi aytiladi.
  Operator tahrirlay olmaydigan maydon `is_required` bo'la olmaydi (DECISIONS T21, T22).
- Yopilgan (WON/LOST) lidni boshqa etapga faqat ROP o'tkazadi (qayta ochish), boshqalarga 403.
- `DELETE /leads/{id}/` — faqat ROP; bron, sotuv yoki shartnomasi bor lid o'chirilmaydi (400).
- `POST /leads/{id}/merge/ {"source": id}` — faqat ROP: ikkinchi lidning lentasi, vazifa, izoh, qo'ng'iroq,
  uchrashuv/bron/shartnomalari shu lidga ko'chadi, telefonlari qo'shiladi, bo'sh maydonlar to'ldiriladi;
  `source` o'chadi, lentaga `lead_merged` yoziladi.
- Bir vaqtda tahrirlash: `PATCH` da `base_custom_data` (tahrir boshlangandagi qiymatlar) yuborilsa va shu orada
  boshqa xodim o'zgartirgan bo'lsa — 409, `conflicts: {kod: joriy qiymat}`, hech narsa yozilmaydi.
- Ko'rinish: operator — `responsible=o'zi`, ofis menejeri — `office_manager=o'zi`, ROP — hammasi.
- Filtrlar: `q`, `stage`, `source`, `responsible` (`none` ham), `office_manager`, `quality`, `loss_reason`,
  `tag`, `created_from/to`, `closed_from/to` (yopilgan sana), `stage_kind` (`lost`, `won`…), `is_closed`, `state`, qo'shimcha maydonlar `cf_<kod>`, `cf_<kod>_min`, `cf_<kod>_max`.
- 10 000 lidda qidiruv va filtrlar 70 ms dan tez (TZ talabi: 1 s).

## Vazifa va izohlar (activity)

- Vazifa muddati: `due_at` yoki `due_preset` (`15m`, `1h`, `today`, `tomorrow`, `week`).
- `GET /tasks/?bucket=overdue|today|tomorrow|later|done` — sukut bo'yicha o'zimning vazifalarim;
  ROP: `?responsible=all` yoki id. Kalendar: `?due_from=&due_to=`.
- Yopish: `POST /tasks/{id}/complete/ {"result": "..."}` — natija majburiy; javobdagi
  `lead_has_open_task=false` bo'lsa frontend yangi vazifa so'raydi.
- Izoh o'chirilmaydi, tahrir tarixi saqlanadi. Fayllar faqat `/api/notes/{id}/file/` orqali, ruxsat bilan.
- Etapga o'tishda vazifa va izoh shu so'rovda: `{"stage": 3, "task": {"due_preset": "1h"}, "note": "..."}`.
- Lid lentasi: `GET /leads/{id}/feed/?limit=50&before=...&only=notes|tasks|calls|system` — voqealar, izohlar,
  vazifalar + mahkamlanganlar. Frontend kartani, lentani va vazifalarni har 10 soniyada yangilaydi.
  Ofis kartochkasi maydonlarining o'zgarishi (`cf:<kod>`) operator lentasida ko'rinmaydi.
- Lidda `has_open_task=false` — "vazifasiz lid" qizil belgisi; filtr `?task_status=none|overdue|today|has`.

## Uchrashuvlar (meetings)

- ROP ofis menejerlari uchun ish jadvali (`work-schedules`) va dam olish kunlarini (`days-off`) kiritadi.
- `GET /meetings/slots/?date=2026-12-09&days=7` — bo'sh soatlar. Operator faqat shu ro'yxatdagi bo'sh slotni oladi;
  ofis menejeri va ROP `outside_schedule=true` bilan jadvaldan tashqari yoza oladi.
- Bitta ofis menejerida ikki faol uchrashuv vaqti ustma-ust tushmaydi — baza darajasida qulf
  (PostgreSQL exclusion constraint). Band slotga yozish — 409.
- Kalendar: `GET /meetings/?date=` yoki `?date_from=&date_to=`; ofis menejeriga sukut bo'yicha bugungi uchrashuvlar.
- `arrived` (Keldi), `no-show` (Kelmadi — mas'ul operatorga vazifa), `reschedule` (vaqt yoki menejerni ko'chirish),
  `cancel` (sabab majburiy). Bir mijozning har bir uchrashuvi tarixda alohida qoladi.
- "Uchrashuv belgilandi" etapiga o'tish uchun kelajakdagi uchrashuv shart; o'tish oynasida
  `{"stage": 5, "meeting": {"office_manager": 3, "starts_at": "..."}}` bilan birga yaratiladi.

## Uylar, bron va sotuv (realty)

- Tuzilma: loyiha → blok → podyezd → qavat → kvartira. Hamma ko'radi, qo'shish va narxni faqat ROP o'zgartiradi.
  Umumiy narx bo'sh qoldirilsa `maydon × m² narxi`.
- Shaxmatka: `GET /realty/buildings/{id}/chessboard/?rooms=1,2&price_max=60000` — qavatlar yuqoridan pastga,
  filtrga mos kelmagan kvartiralar ham qaytadi (`matches: false`), frontend ularni xira ko'rsatadi.
- Excel: `GET /realty/import-template/` shablon, `POST /realty/import/` (`dry_run=true` — faqat tekshiradi).
  Bitta xato bo'lsa hech narsa saqlanmaydi, xatolar qator raqami bilan qaytadi. Qayta yuklash mavjud
  kvartirani yangilaydi (loyiha + blok + raqam bo'yicha). Bron/sotilgan holatni Excel o'zgartira olmaydi.
- Bo'lib to'lash: `GET /realty/apartments/{id}/installment/?down_payment=&months=12,24,36`. Oxirgi oy qoldiqni yopadi.
- Bron: ofis menejeri yoki ROP. Bitta kvartirada bitta faol bron — baza darajasida qulf, band bo'lsa 409.
  Muddat sozlamalardagi `booking_days` (sukut 3 kun); uzoqroq muddat va uzaytirish — faqat ROP.
  Muddati o'tgan bron avtomatik yopiladi va kvartira bo'shaydi (`manage.py expire_bookings` — zaxira cron).
- Sotuv: shu mijozning broni bo'lsa bron sotuvga aylanadi. Chegirma `max_discount_percent` dan oshsa faqat ROP.
  Summa va valyuta kvartiraniki bo'yicha (so'mda bo'lsa so'mda, dollarda bo'lsa dollarda).
- **Kvartirasiz sotuv (kurs, xizmat, tovar; B11):** `POST /realty/sales/ {lead, title, price, currency?}` —
  nima sotilgani matnda, summa qo'lda, valyuta sukut UZS; katalog va chegirma yo'q. Sotuvda `apartment` yoki
  `title` — aniq bittasi (bazada `sale_has_subject`). Etap o'tishida ham: `sale: {title, price, currency?}`.
  Shartnoma va bo'lib to'lash, Ish stoli "Sotuv"/"Tushum", reyting va KPI bu sotuvni ham hisoblaydi; portret
  (xona/maydon) faqat kvartiralar. Shartnoma shablonida `{{product}}` = nima sotildi.
- Bekor qilish: ofis menejeri sabab va qaytariladigan summa bilan so'raydi → ROP tasdiqlaydi yoki rad etadi
  (`?cancel_requested=1` — kutilayotganlar). ROP o'zi bekor qilsa darhol.
- Voronka: "Bron qildi" faol bron, "Sotib oldi" sotuv talab qiladi; o'tish oynasida birga yaratiladi:
  `{"stage": 7, "booking": {"apartment": 12, "amount": "1000"}}`. O'tish rad etilsa bron ham saqlanmaydi.
- Demo: `seed_defaults --demo` 2 blok × 9 qavat × 36 kvartira qo'shadi.
- **Soha shabloni (B8):** `apply_preset uy|kurs|umumiy [--dry-run]` — etaplar, maydonlar, ro'yxatlar, vazifa turlari,
  teglar va Ko'chmas mulk moduli (`configurator/presets.py`). Hech narsa o'chirilmaydi: boshqa shablonniki nofaol
  bo'ladi; etap vazifasi (slot) bo'yicha qayta nomlanadi — lidlari joyida; shablonda yo'q etap arxivlanib lidlari
  ko'chiriladi. ROP qo'shgan sozlamalarga tegilmaydi. Productionda avval `--dry-run`.
- **Ko'chmas mulk moduli** (`config/settings` → `realty_enabled`): o'chiq bo'lsa bron va kvartira sotuvi 400
  (kvartirasiz sotuv ishlaydi); frontend kvartira/bron tugmalari, "Bronlar" plitkasi, KPI "Bron" ustuni, mijoz portreti
  va etapdagi "Bron" talabini yashiradi. Eski bron va sotuvlar saqlanadi.

## Avtomatika (automation)

- **Taqsimlash:** mas'ulsiz tushgan lid (sayt, Meta, ROP qo'lda) ish vaqtida darhol operatorga beriladi.
  Tanlov: eng kam ishlanmagan (1-etapdagi) lidi bor operator, teng bo'lsa eng uzoq lid olmagan.
  Bir vaqtda kelgan lidlar bir odamga yig'ilmaydi (nomzodlar qatori qulflanadi).
  Operatorga `first_call_minutes` (sukut 5) daqiqalik "Qo'ng'iroq" vazifasi va xabar boradi.
- **Ish vaqtidan tashqari** lid navbatda turadi va ish boshlanganda eskisidan boshlab taqsimlanadi.
  Ish vaqti: `config/settings` → `work_start`, `work_end`, `work_days`. Ta'tildagi operator: `accepts_leads=false`.
  Faol operator bo'lmasa ROP'ga soatiga bir marta xabar. `GET/POST /distribution/` — navbat holati, qo'lda taqsimlash.
- **Xabarlar** tizim ichida (`/notifications/`): yangi lid, qayta murojaat, vazifadan 15 daqiqa oldin,
  vazifa 30 daqiqa kechiksa — ROP'ga (TZ 3.6), uchrashuvdan 1 soat oldin, bron muddati tugadi,
  bekor qilish so'rovi (ROP'ga), harakatsiz lidlar (kuniga bir marta ROP'ga). Daqiqalar sozlamalarda.
  **Telegram'ga faqat ROP'ning kunlik hisoboti ketadi** (`TELEGRAM_KINDS`); qolganlari faqat tizim ichida.
- **Telegram ulash:** xodim `GET /notifications/telegram-link/` havolasini ochib Start bosadi (24 soat amal qiladi).
  Chat id ni qo'lda kiritib bo'lmaydi — begona chatga xabar ketmasin.
- **Celery:** `worker` va `beat` docker-compose'da. `REDIS_URL` berilmasa vazifalar shu jarayonda bajariladi.

## Integratsiyalar (integrations)

- **Sayt formasi:** ROP forma yaratadi → `POST /api/integrations/forms/{token}/submit/` (autentifikatsiyasiz, CORS ochiq,
  IP bo'yicha 20/daqiqa). Maydonlar: `phone`, `name`, `comment`, `page_url`, `utm_*`, `fields{}`, `telegram`.
  Telefon: o'zbek raqami (`90 123 45 67`, `998901234567` ham bo'ladi) va chet el raqami (`+` va 10–15 raqam) keltiriladi;
  tanilmagani ("Islamov", "1234") rad etilmaydi — kiritilgandek saqlanib, lidga "Raqamni tekshiring" tegi qo'yiladi
  (ROP tegni o'chirsa qo'yilmaydi); matnda `@username` bo'lsa Telegram username ga yoziladi. Faqat bo'sh telefon — 400.
  Formaning `tags` (teglar) lidga o'zi qo'yiladi; `telegram` (`@ali`, `t.me/ali` yoki ID) bo'sh bo'lsa
  "Telegram username" (`tg_username`) maydoniga yoziladi. Raqam bazada bo'lsa: yangi lid ochilmaydi, mavjud lidga
  "Qayta ariza qoldirdi: «forma», sana" izohi va mas'ulga "Qo'ng'iroq" vazifasi (birinchi qo'ng'iroq daqiqasi) qo'yiladi.
  `website` — bot tuzog'i (to'ldirilsa jim o'tkazib yuboriladi). Javobda lid ma'lumoti qaytmaydi. Token sizsa — `regenerate-token`.
  O'chirish: lid kelmagan forma bazadan butunlay o'chadi, lid kelgani faqat faolsizlantiriladi (`is_active=false`).
  ```js
  fetch(URL, {method: "POST", headers: {"Content-Type": "application/json"},
              body: JSON.stringify({phone, name, utm_source, utm_campaign, page_url: location.href})})
  ```
- **Meta lid formalari:** webhook `GET/POST /api/integrations/meta/webhook/` (`META_VERIFY_TOKEN`, imzo `META_APP_SECRET`
  bilan tekshiriladi). Sahifa tokeni `meta/pages` ga yoziladi (API'da qaytmaydi). Lid fon vazifasida Graph API'dan o'qiladi;
  tarmoq xatosida 6 martagacha qayta urinadi, `meta/leads/?status=failed` — jurnal, `retry` — qo'lda.
  Bir leadgen ikki marta kelsa ikkinchi lid yaratilmaydi.
- **Telegram bot:** `setWebhook` da `url=.../api/integrations/telegram/webhook/` va `secret_token=TELEGRAM_WEBHOOK_SECRET`.
  Buyruqlar: `/start <kod>` — ulash, `/stop` — uzish, «📊 Hisobot olish» tugmasi yoki `/hisobot` — bugungi xodimlar
  hisoboti darhol. Tugma va hisobot faqat ulangan ROP'ga; operatorga "faqat rahbar uchun" javobi.
- Kalitlar faqat muhitda: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `META_APP_SECRET`,
  `META_VERIFY_TOKEN` (`.env` faylga, u gitga tushmaydi).


## Telefoniya (telephony)

- onlinePBX'da HTTP-bildirishnoma manzili: `https://<domen>/api/telephony/onlinepbx/<ONLINEPBX_WEBHOOK_TOKEN>/`.
  Token noto'g'ri yoki sozlanmagan bo'lsa 403 qaytadi.
- Bitta qo'ng'iroqning hamma voqealari (boshlandi, javob berildi, tugadi) bitta yozuvga yig'iladi (`uuid` bo'yicha).
  Tugagan qo'ng'iroq qayta kelsa e'tiborsiz qoldiriladi.
- Xodim ichki raqam bo'yicha aniqlanadi: ROP xodim kartasida `pbx_extension` ni to'ldiradi (yagona, faqat raqam).
- Kiruvchi qo'ng'iroq:
  - raqam bazada bo'lsa mas'ulga "Qo'ng'iroq: ..." xabari boradi (frontend lid kartasini ochadi);
  - notanish raqam bo'lsa "Kiruvchi qo'ng'iroq" manbasi bilan yangi lid ochiladi va navbat bilan taqsimlanadi.
- Javobsiz kiruvchi qo'ng'iroq: mas'ulga "qayta qo'ng'iroq" vazifasi va xabar. Ochiq qo'ng'iroq vazifasi bo'lsa
  ikkinchisi qo'yilmaydi. Ish vaqtidan tashqarida vazifa ertalabki ish boshlanishiga qo'yiladi.
- Gaplashilgan yoki chiquvchi qo'ng'iroq lidni "ishlangan" qiladi (`last_activity_at`). Javobsiz kiruvchi — yo'q.
- Kartadan qo'ng'iroq: `POST telephony/calls/originate {lead, phone?}` — avval xodimning telefoni jiringlaydi.
  Mijozda bir nechta raqam bo'lsa frontend qaysi biriga so'raydi; tugagach natija va keyingi vazifa oynasi chiqadi.
- Suhbat 10 soniyadan uzun bo'lgan chiquvchi qo'ng'iroq mas'ulning eng eski ochiq "Qo'ng'iroq" vazifasini
  avtomatik bajaradi (natija: suhbat davomiyligi, lentada `auto: true`).
  Faqat o'ziga biriktirilgan lid va mijozning o'z raqamiga.
- Kiruvchi qo'ng'iroq oynasi: `GET telephony/calls/live/` — menga hozir kelayotgan (jiringlayotgan/suhbatdagi)
  kiruvchi qo'ng'iroqlar, lid nomi va etapi bilan. Xodim ichki raqamdan aniqlanmasa — lid mas'uliga. 10 daqiqadan
  eskisi ko'rsatilmaydi (tugash voqeasi kelmay qolsa oyna osilib qolmasin). Frontend har 5 soniyada so'raydi.
- Yozuv: ro'yxatda havola ko'rinmaydi; `GET telephony/calls/{id}/recording` ruxsatni tekshirib havolani beradi.
  Faqat `https://` havolalar saqlanadi.
- Muhit o'zgaruvchilari: `ONLINEPBX_DOMAIN`, `ONLINEPBX_API_KEY`, `ONLINEPBX_WEBHOOK_TOKEN`.
- **Ulashdan oldin:** onlinePBX webhook maydon nomlari (`uuid`, `direction`, `caller`, `callee`, `event`,
  `call_duration`, `dialog_duration`, `download_url`) va `call/now.json` so'rovini haqiqiy akkauntda bir marta
  tekshirish kerak — rasmiy hujjat ochiq emas, nomlar uchinchi tomon manbalaridan olingan.

## Dashboard va reja (dashboard)

- `GET dashboard?period=today|yesterday|week|month|custom&date_from&date_to&user&pipeline&project`
  - `leads` — davrda yaratilgan, qaytgan, manba va sifat bo'yicha; hozirgi holat: yangi, ishda, eski.
  - `tasks` — muddati o'tgan, bugungi, davrda bajarilgan, vazifasiz lidlar.
  - `calls` — kiruvchi, chiquvchi, javobsiz, gaplashilgan daqiqa, birinchi javob tezligi (soniya).
  - `funnel` — har etapda hozir nechta lid va summa (valyuta bo'yicha alohida), davrda yaratilgan lidlar qaysi
    etapgacha yetgani va konversiya, etapda o'rtacha necha kun. Etap tashlab o'tilsa ham oldingisi "o'tilgan" sanaladi.
  - `sales` — uchrashuv (belgilangan, kelgan, kelmagan), bron, sotuv, sotilgan m², summa; oylik reja va bajarilish %.
  - `finance` — davrda tushgan pul, davrda kutilgan to'lovlar, muddati o'tgan qarz (valyuta bo'yicha),
    qarzdor shartnomalar soni, tasdiq kutayotgan to'lovlar.
  - `losses` — yo'qotish sabablari va qaysi etapdan chiqib ketgani.
- Operator va ofis menejeri faqat o'z ko'rsatkichini ko'radi (`user` parametri e'tiborsiz). ROP — hammasini yoki
  `?user=` bo'yicha.
- `pipeline` berilsa hamma blok shu voronka lidlari bo'yicha, `sales.plan` — `null` (reja voronkalarga bo'linmaydi).
  Berilmasa va faol voronka bir nechta bo'lsa `funnel.stages` bo'sh, o'rniga `funnel.pipelines` — voronkalar kesimi.
  `reports/forecast` ham shunday (`pipelines`); `reports/marketing` da voronka tanlansa xarajat ko'rsatilmaydi.
- `GET dashboard/staff` — xodimlar reytingi: lid, qo'ng'iroq, uchrashuv, bron, sotuv, konversiya, reja %.
- `dashboard/plans` — oylik reja (uchrashuv, sotuv, summa). ROP qo'yadi; `user` bo'sh — kompaniya rejasi.
  Xodim o'z rejasini va kompaniya rejasini ko'radi.
- Kunlik hisobot: sozlamadagi `daily_report_time` (sukut bo'yicha 19:00) dan keyin har ROP'ga kuniga bir marta
  tizim ichida va Telegram'da qisqa hisobot. Har operator va ofis menejeri uchun alohida blok, faqat noldan farqli
  qatorlar: ishlagan mijozlar (o'zi harakat qilgan yoki qo'ng'iroq qilgan lidlar soni), qo'ng'iroqlar va gaplashgan
  daqiqa, yangi lidlar, qaysi etapga nechta o'tkazgani, izohlar, bajarilgan va muddati o'tgan vazifalar, uchrashuv
  va sotuv. Ishi bo'lmagan xodim — "Bugun faoliyat yo'q". Uzun matn Telegram'ga bir necha xabar bo'lib ketadi.
  Tushum (B9): shu kuni yozilgan, bekor qilinmagan sotuvlar narxi (kvartira yoki kvartirasiz) — Ish stolidagi
  "Tushum" bilan bir xil; valyutalar alohida. "Tasdiqlangan to'lovlar": shu sanada to'langan va tasdiqlangan
  shartnoma to'lovlari, usuli bilan (Payme, Click, qolgani "Boshqa"). Har xodim blokida — o'z lidlaridan
  (mas'ul yoki ofis menejeri bo'yicha).

## Hisobotlar (reports)

Hamma endpoint **faqat ROP**. Filtrlar dashboard bilan bir xil (`period`, `date_from`, `date_to`, `user`, `pipeline`,
`project`), faqat sukut bo'yicha davr — `month`. Ta'riflar ham dashboard'niki: umumiy raqamlar mos tushadi (testda).
Pul hech qachon valyutalar orasida qo'shilmaydi — har summa `{valyuta: summa}`.

- `GET reports/marketing?group_by=source|campaign` — davrda kelgan lidlar (kogorta) manba yoki manba + kampaniya
  bo'yicha: lid, sifatli/sifatsiz, uchrashuvga kelgan, sotuv (bekor qilinmagan), summa; reklama xarajati va
  **lid / sifatli lid / uchrashuv / sotuv narxi**. Xarajat bor, lidi yo'q manba ham chiqadi. `user` tanlansa xarajat
  ko'rsatilmaydi (`spend_included: false`) — u xodimlarga bo'linmaydi.
- `reports/ad-spend` — oylik reklama xarajati: oy × manba × (ixtiyoriy) kampaniya × valyuta, yagona. Oy 1-sanaga
  keltiriladi. Davr oyni qisman qamrasa xarajat kunlar ulushida olinadi (1–15-iyun = iyunning 15/30 qismi).
  Kampaniya nomi lid kartasidagi `campaign` bilan aynan bir xil bo'lsa bog'lanadi.
- `GET reports/portrait?basis=leads|buyers` — mijoz portreti: manba va faol qo'shimcha maydonlar (ro'yxat, ko'p
  tanlov, belgi — qiymatlar soni; son — min/o'rtacha/mediana/max) bo'yicha. `buyers` — davrda sotib olganlar,
  qo'shimcha ravishda xona soni, o'rtacha maydon va narx.
- `GET reports/losses` — dashboard yo'qotish bloki + xodim, manba va sabab × etap jadvali.
- `GET reports/finance` — `summary` (dashboard moliya bloki bilan bir xil) + oylar va to'lov usuli bo'yicha tushum,
  **qarz yoshi** (muddati o'tgan kun: 1–30, 31–60, 60+) va qarzdor shartnomalar ro'yxati (eng eski kechikish birinchi).
- `GET reports/kpi` — `dashboard/staff` qatorlari + oylik rejaning hamma ko'rsatkichlari (uchrashuv, sotuv, summa)
  va bajarilish %. Reja faqat davr bitta oy ichida bo'lsa solishtiriladi.
- `GET reports/forecast` — ochiq bitimlar summasi har etapda × shu etapdan sotuvgacha yetish ehtimoli. Ehtimol so'nggi
  365 kunda yopilgan lidlardan (butun kompaniya bo'yicha): etapga yetganlardan nechtasi "yutilgan" etapda yopilgan.
  `sample` — namuna hajmi; kichik bo'lsa ehtimolga ishonmang.
- `GET reports/export?report=<nomi>&file_format=xlsx|pdf&<shu filtrlar>` — Excel: birinchi varaq — davr, filtrlar,
  kim yuklab oldi; keyin jadvallar, pul ustunlari valyuta bo'yicha alohida. PDF: A4 yotiq, xuddi shu jadvallar;
  shrift DejaVu Sans (`apps/reports/fonts`, litsenziyasi yonida) — kirill harfli ismlar ham chiqadi. Har yuklab olish
  `reports/exports` jurnaliga yoziladi (kim, qachon, format, filtrlar, IP) — jurnal faqat o'qiladi.
- `GET reports/leads-export?<lidlar ro'yxati filtrlari>` — lidlar ro'yxati Excel'da (faqat ROP, telefon raqamlari bor): ID, mijoz, telefonlar, etap, holat, mas'ul, manba, summa, teglar, keyingi vazifa, sanalar va ROP'ga ko'rinadigan qo'shimcha maydonlar; ikkinchi varaqda filtrlar. Ko'pi bilan 20 000 lid (ko'p bo'lsa 400 — filtrni toraytiring). Har yuklab olish `reports/exports` jurnaliga `report=leads` bilan yoziladi.

## Shartnoma va to'lovlar (contracts)

- Shartnoma faol sotuvdan tuziladi: bitta sotuv — bitta shartnoma. Narx va valyuta sotuvdan olinadi.
  Valyuta bo'yicha qayta hisoblash yo'q; to'lovdagi `exchange_rate` faqat ma'lumot uchun.
- Raqam yil bo'yicha ketma-ket: `2026-0001` (parallel so'rovda ham takrorlanmaydi).
- Holatlar: loyiha → imzolandi → yakunlandi (hammasi to'langanda o'zi). Sotuv bekor qilinsa (ROP tasdig'i bilan)
  shartnoma ham "bekor qilindi" bo'ladi.
- Grafik: boshlang'ich to'lov (shartnoma kuni) + N oy. Oylik summa yaxlitlanadi, oxirgi oy qoldiqni yopadi.
  31-yanvardan boshlansa: 28-fevral, 31-mart, ... (oy oxiri siljimaydi). Notekis grafik:
  `PUT contracts/{id}/schedule` (jami summaga teng bo'lishi shart). Imzolangandan keyin shartlar o'zgarmaydi.
- To'lov: ofis menejeri chek bilan kiritadi (PDF/JPG/PNG, 10 MB gacha, fayl turi ichidan tekshiriladi),
  ROP tasdiqlaydi yoki sabab bilan rad etadi. ROP kiritsa darhol tasdiqlanadi.
  Tasdiq kutayotganlar bilan birga shartnoma summasidan oshib ketish mumkin emas.
  Tasdiqlangan to'lovlar grafik qatorlariga muddat tartibida taqsimlanadi.
- Word shablon: ROP `.docx` yuklaydi, matnda `{{client_name}}` kabi belgilar (ro'yxati —
  `contract-templates/placeholders`). Noma'lum belgili shablon qabul qilinmaydi. Shablon yuklanmagan bo'lsa
  namuna shablon ishlatiladi (`contract-templates/default` dan yuklab olib, tahrirlab qaytarish mumkin).
  Loyihaga biriktirilgan shablon umumiysidan ustun.
- Eslatmalar (Celery, har soat): to'lovdan `payment_reminder_days` (sukut 3) kun oldin mas'ul ofis menejeriga
  xabar; kechiksa unga "To'lov eslatmasi" vazifasi (har grafik qatoriga bir marta). Mijozga SMS — SMS integratsiyasi
  bilan keyingi bosqichda.
- Ruxsat: operator faqat ko'radi (o'z lidlari); ofis menejeri o'z mijozlari bo'yicha tuzadi va kiritadi;
  tasdiqlash — faqat ROP. Chek va shartnoma fayli faqat ruxsat bilan yuklab olinadi.
