# Uy CRM

Uy-joy quruvchi kompaniya uchun sotuv CRM'i: lidlar va voronka, vazifalar, ofis uchrashuvlari, shaxmatka va bron,
shartnoma va to'lov grafigi, telefoniya, Telegram va Meta integratsiyalari, dashboard.

- **Backend:** Django 6 + DRF + PostgreSQL + Celery — [backend/README.md](backend/README.md)
- **Frontend:** React 19 + Vite + TanStack Query + Tailwind — [frontend/README.md](frontend/README.md)

## Tez boshlash

```bash
docker compose up -d --build
docker compose exec api python manage.py seed_defaults --demo
cd frontend && npm install && npm run dev
```

Frontend: http://localhost:5173 · Swagger: http://localhost:8000/api/docs/

## Hujjatlar

| Hujjat | Mazmuni |
|---|---|
| [docs/HANDOFF.md](docs/HANDOFF.md) | **Shu yerdan boshlang:** hozirgi holat, jarayondagi ish, nozik joylar |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Bosqichlar, qolgan ishlar, tayyorlik shartlari |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Tuzilma, ma'lumot modeli, modullar aloqasi |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Lokal muhit, buyruqlar, kod qoidalari, yangi modul |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Productionga chiqarish ro'yxati, muhit o'zgaruvchilari |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Qabul qilingan qarorlar va ochiq savollar |
| [PLAN.md](PLAN.md) | Dastlabki ish rejasi (TZ asosida) |
