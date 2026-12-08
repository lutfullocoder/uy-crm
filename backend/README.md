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
| `accounts` | tayyor | `auth/login`, `auth/refresh`, `auth/me`, `users` (+`deactivate`), `teams` |
| `configurator` | tayyor | `config/pipelines`, `config/stages` (+`reorder`, `archive`), `config/fields`, `config/references`, `config/tags`, `config/task-types`, `config/settings` |
| `crm` | tayyor | `leads` (+`move`, `history`, `check-phone`, `summary`, `bulk`), `contacts` (+`phones`) |
| `activity` | tayyor | `tasks` (+`complete`, `counts`), `notes` (+`revisions`, `file`), `leads/{id}/feed` |
| `meetings` | tayyor | `meetings` (+`slots`, `arrived`, `no-show`, `reschedule`, `cancel`), `work-schedules`, `days-off` |
| `realty` | tayyor | `realty/projects`, `realty/buildings` (+`chessboard`), `realty/entrances`, `realty/apartments` (+`installment`, `layout`), `realty/bookings` (+`extend`, `cancel`, `approve-cancel`, `reject-cancel`), `realty/sales` (+ bekor qilish), `realty/import`, `realty/import-template` |
| integratsiya, avtomatika, … | keyingi | |

## Qoidalar

- Sozlamalardagi hamma narsa soft delete: `DELETE` → `is_active=false`. ROP `?include_inactive=1` bilan ko'radi.
- Etapni o'chirish faqat `POST /config/stages/{id}/archive/ {"move_to": id}` orqali.
- Qo'shimcha maydon qiymatlari `apps.configurator.services.validate_custom_data` orqali tekshiriladi.
- Operator `office` bo'limidagi maydonlarni ko'rmaydi va yoza olmaydi.

## Lidlar (crm)

- Telefon `+998XXXXXXXXX` ko'rinishiga keltiriladi va yagona. Raqam qayta tushsa yangi lid ochilmaydi:
  eski lidga "Qaytgan" belgisi qo'yiladi, yo'qotilgan bo'lsa voronka boshiga qaytadi.
- Etap faqat `POST /leads/{id}/move/` orqali o'zgaradi. Majburiy maydonlar shu so'rovda yuboriladi;
  yetishmasa 400 va hech narsa saqlanmaydi.
- Ko'rinish: operator — `responsible=o'zi`, ofis menejeri — `office_manager=o'zi`, ROP — hammasi.
- Filtrlar: `q`, `stage`, `source`, `responsible` (`none` ham), `office_manager`, `quality`, `loss_reason`,
  `tag`, `created_from/to`, `state`, qo'shimcha maydonlar `cf_<kod>`, `cf_<kod>_min`, `cf_<kod>_max`.
- 10 000 lidda qidiruv va filtrlar 70 ms dan tez (TZ talabi: 1 s).

## Vazifa va izohlar (activity)

- Vazifa muddati: `due_at` yoki `due_preset` (`15m`, `1h`, `today`, `tomorrow`, `week`).
- `GET /tasks/?bucket=overdue|today|tomorrow|later|done` — sukut bo'yicha o'zimning vazifalarim;
  ROP: `?responsible=all` yoki id. Kalendar: `?due_from=&due_to=`.
- Yopish: `POST /tasks/{id}/complete/ {"result": "..."}` — natija majburiy; javobdagi
  `lead_has_open_task=false` bo'lsa frontend yangi vazifa so'raydi.
- Izoh o'chirilmaydi, tahrir tarixi saqlanadi. Fayllar faqat `/api/notes/{id}/file/` orqali, ruxsat bilan.
- Etapga o'tishda vazifa va izoh shu so'rovda: `{"stage": 3, "task": {"due_preset": "1h"}, "note": "..."}`.
- Lid lentasi: `GET /leads/{id}/feed/?limit=50&before=...` — voqealar, izohlar, vazifalar + mahkamlanganlar.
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
- Bekor qilish: ofis menejeri sabab va qaytariladigan summa bilan so'raydi → ROP tasdiqlaydi yoki rad etadi
  (`?cancel_requested=1` — kutilayotganlar). ROP o'zi bekor qilsa darhol.
- Voronka: "Bron qildi" faol bron, "Sotib oldi" sotuv talab qiladi; o'tish oynasida birga yaratiladi:
  `{"stage": 7, "booking": {"apartment": 12, "amount": "1000"}}`. O'tish rad etilsa bron ham saqlanmaydi.
- Demo: `seed_defaults --demo` 2 blok × 9 qavat × 36 kvartira qo'shadi.

