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
| `configurator` | tayyor | `config/pipelines`, `config/stages` (+`reorder`, `archive`), `config/fields`, `config/references`, `config/tags`, `config/task-types` |
| `crm`, `activity`, `meetings`, … | keyingi | |

## Qoidalar

- Sozlamalardagi hamma narsa soft delete: `DELETE` → `is_active=false`. ROP `?include_inactive=1` bilan ko'radi.
- Etapni o'chirish faqat `POST /config/stages/{id}/archive/ {"move_to": id}` orqali.
- Qo'shimcha maydon qiymatlari `apps.configurator.services.validate_custom_data` orqali tekshiriladi.
- Operator `office` bo'limidagi maydonlarni ko'rmaydi va yoza olmaydi.
