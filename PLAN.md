# Uy CRM — ish rejasi

Manba: `Uy CRM TZ.pdf` (07.12.2026). Backend — Python.

> Bu dastlabki reja. Hozirgi holat — [docs/HANDOFF.md](docs/HANDOFF.md), qolgan ishlar — [docs/ROADMAP.md](docs/ROADMAP.md),
> rejadan farqlar (Django 6, React + Vite va boshqalar) — [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#7-dastlabki-rejadan-farqlar).

## 1. Texnik qarorlar

| Qatlam | Tanlov | Nega |
|---|---|---|
| Backend | **Django 5 + Django REST Framework** | Tayyor auth, ORM, migratsiya, admin panel (ROP uchun zaxira), ruxsatlar. CRM uchun FastAPI'dan tezroq chiqadi |
| Real vaqt | Django Channels (WebSocket) | Yangi lid, shaxmatka, chat jonli yangilanadi |
| Fon ishlari | Celery + Redis (+ celery beat) | Eslatmalar, robotlar, bron muddati, kunlik hisobot |
| Baza | PostgreSQL 16 | JSONB, qisman unique indeks, `SELECT ... FOR UPDATE` |
| Fayllar | S3 turidagi saqlash (MinIO lokal) | Pasport, shartnoma, chek, qo'ng'iroq yozuvi |
| API hujjati | drf-spectacular (OpenAPI) | Frontend shu sxemadan TypeScript tiplar oladi |
| Testlar | pytest + pytest-django + factory_boy | |
| Frontend | Next.js + TypeScript + Tailwind | TZ bo'yicha |
| Ishga tushirish | Docker Compose: api, worker, beat, postgres, redis, minio | |

### Muhim arxitektura qarorlari

1. **Qo'shimcha maydonlar — JSONB.** `custom_fields` jadvali maydon ta'rifini saqlaydi (turi, rol, majburiyligi, tartibi), qiymatlar esa `leads.custom_data` JSONB ustunida + GIN indeks. TZ'dagi `custom_field_values` (EAV) varianti 10 000 lidda filtrni sekinlashtiradi.
2. **Etap, sabab, manba, teg — bazada**, kodda faqat ularning `id`si. Etap o'chirilsa — lidlar boshqa etapga ko'chiriladi (soft delete).
3. **Etapga o'tish qoidasi serverda tekshiriladi:** har etapda `required_fields` ro'yxati; to'ldirilmasa API 400 qaytaradi.
4. **Ruxsatlar serverda:** har bir queryset rol bo'yicha toraytiriladi (operator — o'z lidlari, ofis menejeri — o'z uchrashuvlari mijozlari, ROP — hammasi).
5. **Takror raqam:** telefon `+998XXXXXXXXX` ko'rinishiga keltiriladi, `contact_phones.phone` unique. Qayta tushsa — eski lidga "Qaytgan" holati.
6. **Bron qulfi:** `bookings` da `UNIQUE (apartment_id) WHERE status = 'active'` + tranzaksiyada `select_for_update`. Ikki kishi bir kvartirani bron qila olmaydi.
7. **Uchrashuv qulfi:** `UNIQUE (office_manager_id, starts_at)` + ish jadvaliga tekshiruv.
8. **Pul:** `Decimal`, valyuta ustuni, har kungi kurs `exchange_rates`da; qarzdorlik qaysi kurs bo'yicha hisoblanishini ROP bilan kelishib olish kerak (TZ'da yo'q).
9. **Audit:** har bir o'zgarish `audit_log`ga (kim, qachon, eski → yangi). Lid tarixi lentasi shu `events` jadvalidan chiqadi.

## 2. Backend tuzilishi (Django app'lar)

```
backend/
  config/              # settings, urls, asgi, celery
  apps/
    accounts/          # users, roles, teams, work_schedules, 2FA (ROP)
    configurator/      # pipelines, stages, custom_fields, choice lists (sabablar, manbalar), tags, task_types
    crm/               # contacts, contact_phones, leads, stage_history, lead_tags
    activity/          # tasks, notes (pin, @mention, tahrir tarixi), events lentasi, files
    meetings/          # meetings, bo'sh vaqtlar, Keldi/Kelmadi/Ko'chirish
    realty/            # projects, buildings, entrances, floors, apartments, Excel import
    sales/             # bookings, contracts, payment_schedules, payments, discounts, exchange_rates
    automation/        # robot qoidalari (hodisa → shart → amal), lid taqsimlash, notifications
    integrations/      # sayt formasi, Meta lead ads, telefoniya, Telegram bot, SMS
    reports/           # dashboard bloklari, hisobotlar, Excel/PDF eksport
    audit/             # audit_log
  tests/
```

## 3. Bosqichlar

TZ'dagi bosqichlar saqlanadi, backend ichida tartib quyidagicha.

### Bosqich 0 — Dizayn va poydevor (2 hafta)
- Figma maketlar (dizayner) — parallel.
- Backend: repo, Docker Compose, Django loyiha, CI (lint + test), `accounts` (login, JWT, 3 rol), OpenAPI.
- **Tayyor:** `docker compose up` bilan API ochiladi, 3 rolda login ishlaydi.

### Bosqich 1 — MVP (8 hafta)
| Hafta | Backend | Tayyor sharti |
|---|---|---|
| 1–2 | `configurator`: voronka, etaplar, maydonlar, sabablar, teglar CRUD | ROP API orqali etap qo'shadi, tartiblaydi |
| 2–3 | `crm`: kontakt, lid, telefon normalizatsiya, takror raqam, rol bo'yicha ko'rinish | Operator boshqa operator lidini ko'rmaydi (test) |
| 3–4 | Etapga o'tish + majburiy maydonlar, stage_history, lid holati (Yangi/Ishda/Eski/Qaytgan), filtr va qidiruv | 10 000 lidda qidiruv < 1 s |
| 4–5 | `activity`: vazifa, izoh, voqealar lentasi, "vazifasiz lid" belgisi | Vazifa yopilganda natija majburiy |
| 5–6 | `meetings`: ish jadvali, bo'sh vaqtlar, band soatga yozib bo'lmaydi, Keldi/Kelmadi | Kelmagan mijoz vazifa bilan operatorga qaytadi |
| 6–7 | Ofis kartochkasi natijalari (Sotib oldi/Bron/Kutilmoqda/Sotib olmadi), kvartira qo'lda | |
| 7–8 | `integrations`: sayt formasi (UTM), Meta lid formasi; oddiy dashboard; WebSocket | Targetdan lid avtomatik tushadi |
- **Tayyor:** jamoa 1 hafta faqat shu tizimda ishladi.

### Bosqich 2 — Sotuv (4 hafta)
Telefoniya (onlinePBX webhook, yozuv, javobsizga avto-vazifa), Telegram bot, robotlar va lid taqsimlash, Excel import/eksport, ROP'ga 30 daqiqa kechikish xabari.

### Bosqich 3 — Qurilish (6 hafta)
`realty` + shaxmatka API, bron (qulf, muddat, avto-bo'shash), shartnoma shablondan PDF/DOCX, to'lov grafigi va kalkulyator, ROP tasdiqlari, qarzdorlik.
- **Tayyor:** bitta kvartira ikki marta sotilmaydi (parallel so'rov testi), qarzdorlik to'g'ri chiqadi.

### Bosqich 4 — Kengaytirish (4 hafta)
To'liq hisobotlar (marketing, mijoz portreti, yo'qotishlar, moliya, KPI), yagona chat (Telegram, Instagram), SMS, Payme/Click.

## 4. Claude Code agentlari

Loyiha papkasida `.claude/agents/` ichida saqlanadi. Har biri o'z ishiga tor fokuslangan.

| Agent | Vazifasi | Qachon ishlatiladi |
|---|---|---|
| `django-backend` | Model, serializer, view, ruxsat, migratsiya yozadi; arxitektura qarorlariga (yuqoridagi 1–9) amal qiladi | Har bir backend modul |
| `db-architect` | Jadval sxemasi, indekslar, constraint'lar, so'rov tezligi (EXPLAIN) | Yangi modul boshlanishidan oldin, sekin so'rov chiqsa |
| `backend-tester` | pytest testlar: rol ruxsatlari, etap qoidalari, bron/uchrashuv poygasi (race), pul hisobi | Har bir modul tugagach |
| `integrations` | Webhooklar: Meta, onlinePBX, Telegram, SMS, Payme/Click; Celery vazifalari | 1-bosqich oxiri, 2- va 4-bosqich |
| `ui-ux-designer` | `frontend/DESIGN.md` (dizayn tizimi) va `frontend/DESIGN_REVIEW.md` (tuzatishlar) ni TZ 11–13 va `ui-ux-pro-max` qoidalari bo'yicha yuritadi; kod yozmaydi | Har yangi sahifadan keyin, dizayn savolida |
| `nextjs-frontend` | Sahifalar, kanban, kartochka, shaxmatka; OpenAPI'dan tiplar | Frontend ishlari |
| `security-reviewer` | Faqat o'qiydi: ruxsat teshiklari, ma'lumot sizishi, pasport shifrlash, eksport cheklovi | Har bosqich yakunida |

Boshlash uchun yetarli: **django-backend, db-architect, backend-tester**. Qolganlari kerak bo'lgan bosqichda qo'shiladi.

## 5. Qabul qilingan qarorlar (08.12.2026)

1. **Valyuta:** shartnoma qaysi valyutada (so'm yoki dollar) tuzilsa, to'lov grafigi, to'lovlar va qarzdorlik ham shu valyutada yuradi. Kurs bo'yicha qayta hisoblash yo'q; kurs faqat hisobotda umumiy summani ko'rsatish uchun saqlanadi.
2. **Ish vaqtidan tashqari lid:** "taqsimlanmagan" bo'lib turadi, ish boshlanganda operatorlarga navbat bilan beriladi.
3. **Voronka:** bitta voronka — operator etaplaridan keyin ofis etaplari davom etadi.
4. **Shaxmatka va bron MVP'ga olinadi** (obyekt/kvartira ro'yxati + bron qulfi). MVP ~2 haftaga uzayadi.
5. **Asosiy tugma rangi:** TZ'dagi `#2F80ED` o'rniga `#2671D9` — oq matn kontrasti 3.87:1 dan 4.72:1 ga (WCAG AA). Qolgan TZ ranglari o'zgarmaydi.
6. Ochiq: server joyi — shaxsiy ma'lumotlar qonuni bo'yicha yurist bilan tekshiriladi.
