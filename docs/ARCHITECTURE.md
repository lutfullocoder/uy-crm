# Uy CRM — arxitektura

Holat: 2026-12-09. Dastlabki rejadan ([../PLAN.md](../PLAN.md)) farqlar oxirgi bo'limda.

## 1. Umumiy sxema

```
Brauzer (React SPA, :5173)
   │  /api, /media  (Vite proxy; productionda nginx)
   ▼
Django + DRF (api, :8000) ──── PostgreSQL 16 (db)
   │  vazifa yuboradi                 ▲
   ▼                                  │
Redis (broker) ──► Celery worker ─────┤   Telegram, Meta Graph API, onlinePBX API
                   Celery beat  ──────┘   (tashqi so'rovlar faqat worker'da)

Tashqi webhooklar → api: sayt formasi, Meta, Telegram, onlinePBX
```

| Qatlam | Texnologiya |
|---|---|
| Backend | Python 3.13, Django 6, DRF, SimpleJWT, django-filter, drf-spectacular |
| Baza | PostgreSQL 16 (JSONB, qisman unique indeks, exclusion constraint, `select_for_update`) |
| Fon ishlari | Celery 5 + Redis 7 (worker + beat). `REDIS_URL` bo'lmasa vazifalar shu jarayonda bajariladi |
| Fayllar | Lokal `MEDIA_ROOT` (productionda S3 turidagi saqlash rejada) |
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind v4, dnd-kit, Lucide |
| Testlar | pytest, pytest-django, factory_boy |
| Ishga tushirish | Docker Compose: `db`, `redis`, `api`, `worker`, `beat` |

## 2. Backend tuzilmasi

```
backend/
  config/          settings.py (muhitdan o'qiladi), urls.py, celery.py
  apps/
    common/        TimeStampedModel, OrderedActiveModel (tartib + soft delete), ruxsatlar, sahifalash
    accounts/      User (role, pbx_extension, telegram), Team
    configurator/  Pipeline, Stage, CustomField, ReferenceItem (manba/sabab), Tag, TaskType, Script, CompanySettings
    crm/           Contact, ContactPhone, Lead, StageHistory, LeadEvent + hook registri
    activity/      Task, Note, NoteRevision, lid lentasi
    meetings/      WorkSchedule, DayOff, Meeting
    realty/        Project, Building, Entrance, Apartment, Booking, Sale
    automation/    Notification, taqsimlash, eslatmalar, Telegram yuborish
    integrations/  LeadForm, MetaPage, MetaLead
    telephony/     Call, onlinePBX klienti
    dashboard/     SalesPlan, KPI bloklari
    contracts/     ContractTemplate, ContractSequence, Contract, ScheduleItem, Payment, docx generatori
```

Har app ichida bir xil tartib: `models.py` → `services.py` (biznes mantiq, tranzaksiyalar) → `serializers.py`
(faqat kirish/chiqish shakli) → `views.py` (ruxsat + servisni chaqirish) → `urls.py`, `tasks.py` (Celery), `tests/`.
**Qoida:** biznes qoidasi faqat `services.py` da; view va serializer unga tayanadi.

## 3. Ma'lumot modeli (asosiy)

```
Pipeline 1─* Stage (requirements[], required_fields*, kind: open/won/lost)
Contact 1─* ContactPhone (phone UNIQUE, +998XXXXXXXXX)
Contact 1─* Lead ─* StageHistory, LeadEvent, Task, Note, Meeting, Booking, Sale, Call
Lead: stage, responsible (operator), office_manager, source, tags*, custom_data (JSONB), amount+currency, state
Project 1─* Building 1─* Entrance, Apartment (status: available/booked/sold/not_for_sale)
Apartment 1─* Booking (bitta faol — qisman UNIQUE), Sale (bitta faol)
Sale 1─1 Contract 1─* ScheduleItem (0 = boshlang'ich to'lov), Payment (pending/approved/rejected)
```

- **Qo'shimcha maydonlar:** ta'rifi `CustomField` da (tur, bo'lim: operator/office, majburiylik), qiymati
  `Lead.custom_data` JSONB. Operator `office` bo'limini ko'rmaydi va yoza olmaydi.
- **Lid holati** (`new`, `in_work`, `stale`, `returned`, `closed`) saqlanmaydi — `crm.services.annotate_state`
  so'rovda hisoblaydi (vazifa, oxirgi harakat, qaytgan vaqti bo'yicha).
- **Soft delete:** sozlama ro'yxatlari `is_active=false` bo'ladi, tarix buzilmaydi. Etap `archive` orqali,
  lidlari boshqa etapga ko'chiriladi.
- **Voqealar jurnali:** `LeadEvent` (kind + JSON data + actor) — lid lentasi, dashboard va hisobotlar manbai.

## 4. Kesib o'tuvchi mexanizmlar

### Ruxsat va ko'rinish
- Rol tekshiruvi: `common.permissions` (`IsRop`, `IsRopOrReadOnly`) va servislardagi `require_*` funksiyalar.
- Ma'lumot doirasi: `crm.services.visible_leads(user)` — operator: `responsible=o'zi`; ofis menejeri:
  `office_manager=o'zi`; ROP: hammasi. Boshqa modullar shundan hosil qiladi (`visible_tasks`, `visible_sales`,
  `visible_contracts`, `visible_payments`, `visible_calls`).
- Maxfiy fayllar (izoh ilovasi, chek, shartnoma, yozuv) to'g'ridan-to'g'ri `/media` dan emas, ruxsat tekshiradigan
  endpoint orqali beriladi.

### Modullar aloqasi (hook'lar)
`crm.services` ikki registr beradi, app'lar `AppConfig.ready()` da yoziladi:
- `INTAKE_HOOKS` — yangi lid tushganda (masalan, `automation` taqsimlaydi).
- `EVENT_HOOKS` — har `LeadEvent` dan keyin (masalan, `contracts` `SALE_CANCELLED` da shartnomani bekor qiladi,
  `automation` xabar yuboradi).
Shu tufayli `crm` boshqa app'larni import qilmaydi.

### Etapga o'tish
`POST /leads/{id}/move/` → `crm.services.move_lead`: etap shartlari (`task`, `note`, `meeting`, `booking`, `sale`,
majburiy maydonlar) tekshiriladi; vazifa/uchrashuv/bron/sotuv shu so'rovda bitta tranzaksiyada yaratiladi.
Biror shart bajarilmasa hech narsa saqlanmaydi (400).

### Poyga (concurrency) himoyasi
| Joy | Himoya |
|---|---|
| Bitta kvartiraga ikki bron | `UNIQUE (apartment) WHERE status='active'` + kvartira qatori `select_for_update` |
| Ofis menejerida ustma-ust uchrashuv | PostgreSQL exclusion constraint (vaqt oralig'i) + menejer qatori qulfi |
| Takror telefon | `ContactPhone.phone` UNIQUE + `IntegrityError` da qayta urinish |
| Shartnoma raqami | `ContractSequence` (yil) qatori qulfi |
| To'lov va ortiqcha to'lov | shartnoma qatori qulfi |
| Lid taqsimlash | nomzod operatorlar qatorlari qulfi |

### Fon vazifalari (Celery beat)
| Vazifa | Davri |
|---|---|
| Kutayotgan lidlarni taqsimlash | 2 daqiqa |
| Vazifa eslatmasi / kechikkan vazifa ROP'ga | 1 / 2 daqiqa |
| Uchrashuv eslatmasi | 2 daqiqa |
| Bron muddati tugashi | 5 daqiqa |
| Harakatsiz lidlar hisoboti | 6 soat |
| To'lov eslatmasi va kechikkan to'lov vazifasi | 1 soat |
| Kunlik hisobot ROP'ga | 10 daqiqada tekshiradi, kuniga 1 marta yuboradi |

Takror yubormaslik har vazifada belgi maydon (`reminded_at`, `overdue_task_at`, kunlik kalit) orqali.

## 5. API

- Hammasi `/api/` ostida, JWT (`Authorization: Bearer`). Hujjat: `/api/docs/` (Swagger), sxema `/api/schema/`.
- Sahifalash: `?page=`, `?page_size=` (sukut 50, max 200). Sozlama ro'yxatlari sahifalanmaydi.
- Xato formati DRF standarti: `{"field": ["xabar"]}` yoki `{"detail": "..."}`; band resurs — 409.
- Sxema frontend tiplarining manbai: `frontend/src/api/schema.d.ts` (`npm run gen:api`). Shuning uchun har
  endpointda javob serializeri aniq bo'lishi va sxema ogohlantirishsiz bo'lishi shart.

## 6. Frontend tuzilmasi

```
frontend/src/
  api/        client.ts (fetch, JWT, 401 da refresh), schema.d.ts (generatsiya), *.ts — TanStack Query hook'lari
  auth/       AuthContext — foydalanuvchi va rol
  components/ Layout (menyu), dialoglar (Move, Deal, Meeting, Confirm), contracts/, ui
  lib/        format (pul, sana, telefon), stageRules (etap shartlari — backend bilan bir xil mantiq)
  pages/      har menyu bandi uchun sahifa; ichki qismlar pages/<bo'lim>/
```
- Ruxsat UI'da faqat ko'rinish uchun yashiriladi; haqiqiy cheklov backendda.
- Dizayn tokenlari `frontend/DESIGN.md` va Tailwind tema o'zgaruvchilarida; xom rang ishlatilmaydi.

## 7. Dastlabki rejadan farqlar

| PLAN.md da | Haqiqatda | Sabab |
|---|---|---|
| Django 5 | Django 6 | Yangi barqaror versiya |
| Next.js | React + Vite SPA | SSR kerak emas (ichki tizim), oddiyroq deploy |
| `sales` app | `realty` (bron, sotuv) + `contracts` | Bron qulfi kvartira bilan birga turishi uchun |
| `reports`, `audit` app'lari | `dashboard` bor; `reports`, alohida audit — hali yo'q | Navbatda (ROADMAP) |
| Django Channels | Yo'q, frontend polling | 4-bosqichga qoldirildi |
| MinIO / S3 | Lokal media | Productionda qo'shiladi |
| `exchange_rates` jadvali | Yo'q; to'lovda `exchange_rate` faqat ma'lumot | Qaror: valyuta bo'yicha qayta hisob yo'q |
| PDF shartnoma | DOCX (o'z generatori, tashqi kutubxonasiz) | ROP Word'da tahrirlaydi; PDF — keyin |
