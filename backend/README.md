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
| `activity`, `meetings`, `realty`, … | keyingi | |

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
