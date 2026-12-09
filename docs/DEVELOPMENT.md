# Uy CRM — dasturchi uchun yo'riqnoma

## Talablar

- Docker Desktop (Compose v2)
- Node.js 22+ va npm (frontend)
- Python 3.13 — faqat venv'da ishlamoqchi bo'lsangiz (Docker'da shart emas)

## Birinchi marta ishga tushirish

```bash
git clone https://github.com/lutfullocoder/uy-crm.git && cd uy-crm
docker compose up -d --build                                   # db, redis, api, worker, beat
docker compose exec api python manage.py seed_defaults --demo  # voronka, maydonlar, demo xodimlar va uylar
cd frontend && npm install && npm run dev                      # http://localhost:5173
```

| Manzil | Nima |
|---|---|
| http://localhost:5173 | Frontend (Vite, `/api` ni :8000 ga proxy qiladi) |
| http://localhost:8000/api/docs/ | Swagger |
| http://localhost:8000/admin/ | Django admin (`createsuperuser` bilan) |

`seed_defaults` qayta ishga tushirilsa mavjud yozuvlarni buzmaydi. `--demo` faqat lokal uchun
(`rop`, `operator`, `ofis` xodimlari, 2 blok kvartira). Demo parol `backend/README.md` da.

Integratsiya kalitlari kerak bo'lsa loyiha ildizida `.env` yarating (gitga tushmaydi) — ro'yxat
[DEPLOYMENT.md](DEPLOYMENT.md#muhit-ozgaruvchilari) da. Kalitsiz ham tizim ishlaydi, faqat tashqi xizmatga so'rov ketmaydi.

## Kundalik buyruqlar

Backend kodi konteynerga ulangan (`./backend:/app`), `runserver` o'zgarishni o'zi oladi.
Celery worker/beat esa kod o'zgarganda qayta ishga tushiriladi: `docker compose restart worker beat`.

```bash
# backend
docker compose exec api python manage.py makemigrations <app>
docker compose exec api python manage.py migrate
docker compose exec api pytest                               # hamma testlar (~1 daqiqa)
docker compose exec api pytest apps/contracts -x             # bitta modul
docker compose exec api pytest --create-db                   # migratsiyadan keyin (pytest.ini: --reuse-db)
docker compose exec api python manage.py makemigrations --check --dry-run
docker compose exec api python manage.py spectacular --validate --fail-on-warn --file /tmp/schema.yaml

# frontend (frontend/ ichida)
npm run gen:api      # backend sxemasidan src/api/schema.d.ts
npm run lint         # oxlint + tsc
npm run build
```

Lokal venv varianti (Docker'siz api): `backend/README.md` → "Lokal (venv)".

## Commitdan oldin tekshiruv

| O'zgargan | Shart |
|---|---|
| Backend | `ruff check .` toza · `pytest` toza · `makemigrations --check` "No changes" · `spectacular --fail-on-warn` toza |
| API shakli | frontendda `npm run gen:api` · `npm run lint && npm run build` |
| Frontend | `npm run lint && npm run build` |
| Hamma holatda | `git diff --cached` da parol, token, `.env` yo'q |

Commit: `main` ga, o'zbekcha, `modul: qisqa mazmun` (masalan `contracts: to'lov grafigi`).

## Kod qoidalari

**Backend**
- Biznes mantiq `services.py` da, tranzaksiya (`@transaction.atomic`) ham shu yerda. View: ruxsat → serializer
  bilan kirishni tekshirish → servis → javob serializeri.
- Har queryset `visible_*(user)` orqali. Rol tekshiruvi validatsiyadan **oldin** (aks holda 400 xabari begona
  ma'lumot borligini oshkor qiladi).
- Har endpointda `@extend_schema(request=..., responses=...)`; `SerializerMethodField` ga tip (`-> str` yoki
  `@extend_schema_field`). Massiv qaytaradigan `@action` ga `pagination_class=None`.
- `get_queryset` da `swagger_fake_view` tekshiruvi (sxema yaratishda `AnonymousUser`).
- Pul — `Decimal`, `max_digits=18, decimal_places=2`, yonida `currency`.
- Vaqt — `timezone.now()` / `timezone.localdate()` (TIME_ZONE = Asia/Tashkent).
- Xabarlar va izohlar o'zbekcha. Lidda muhim o'zgarish → `log_event(lead, EventKind.X, by, **data)`.
- Tashqi API chaqiruvlari faqat Celery vazifasida; testlarda root `conftest.py` ularni bloklaydi.

**Frontend**
- Server holati faqat TanStack Query'da; har resursga hook `src/api/*.ts` da.
- Tiplar `schema.d.ts` dan (`components['schemas']['X']`); qo'lda tip yozish — faqat sxemada yo'q bo'lsa,
  va `BACKEND_TODO.md` ga yoziladi.
- Rang/o'lcham faqat tokenlar bilan (`bg-panel`, `text-muted`), dizayn — `DESIGN.md`.

## Yangi backend modul qo'shish

1. `db-architect` agenti bilan jadvallar, indekslar, constraint'larni kelishing.
2. `backend/apps/<nom>/` — `apps.py`, `models.py`, `services.py`, `serializers.py`, `views.py`, `urls.py`, `admin.py`,
   `tests/`. `config/settings.py` → `INSTALLED_APPS`, `config/urls.py` → `path("api/...", include(...))`.
3. Boshqa modulga ta'sir hook orqali (`crm.services.EVENT_HOOKS` / `INTAKE_HOOKS`, `AppConfig.ready()` da).
4. Davriy ish bo'lsa `tasks.py` + `CELERY_BEAT_SCHEDULE`, takror yubormaslik belgisi bilan.
5. Testlar (`backend-tester` agenti): har rol uchun ruxsat, ko'rinish doirasi, biznes qoidalari, poyga holati.
6. `backend/README.md` ga modul qatori va qoidalar bo'limi; ROADMAP'da belgini yangilang.
7. Tekshiruvlar (yuqoridagi jadval) → commit → push.

## Testlar haqida

- Fixture'lar: root `backend/conftest.py` (`rop`, `operator`, `office`, `client_for`, `pipeline`, `fields`) va
  app ichidagi `tests/conftest.py`.
- Sukut bo'yicha "ish vaqti emas" (taqsimlash testlarni chalg'itmasin); taqsimlash testi `work_hours` fixture'ini oladi.
- Parallel (poyga) testlari `threading` + `transaction=True` bilan; ular sekinroq, lekin olib tashlamang.

## Muammolar

| Belgi | Yechim |
|---|---|
| Testlar eski sxema bilan yiqiladi | `pytest --create-db` |
| Celery vazifasi eski kodni bajaryapti | `docker compose restart worker beat` |
| Frontend 502 / proxy xatosi | `docker compose ps` — `api` ishlayaptimi |
| `gen:api` xatosi | backend ishlab turishi kerak (`/api/schema/`) |
