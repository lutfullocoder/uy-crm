# Uy CRM — Claude Code uchun

Yangi sessiyada avval [docs/HANDOFF.md](docs/HANDOFF.md) ni o'qing (holat, jarayondagi ish), keyin kerakli hujjatni:
[ROADMAP](docs/ROADMAP.md), [ARCHITECTURE](docs/ARCHITECTURE.md), [DEVELOPMENT](docs/DEVELOPMENT.md),
[DECISIONS](docs/DECISIONS.md). Biznes qoidalari va endpointlar — [backend/README.md](backend/README.md).

## Qat'iy qoidalar

- Hamma ish `main` ga commit va push. **Branch ochmang, almashtirmang.**
- Commit xabari o'zbekcha: `modul: nima qilindi`. Kod izohlari, xato xabarlari, hujjatlar — o'zbek (lotin).
- Parol, token, kalitlarni kod, hujjat yoki commitga yozmang; faqat `.env` (gitda yo'q). Demo parol faqat lokal.
- Ruxsat va ko'rinish doirasi serverda: har queryset `visible_*(user)` orqali; rol tekshiruvi validatsiyadan oldin.
- Biznes mantiq `services.py` da; modullar aloqasi `crm.services.EVENT_HOOKS` / `INTAKE_HOOKS` orqali.
- Dizayn qarorlari faqat `ui-ux-designer` agenti orqali `frontend/DESIGN.md` ga.

## Tugatishdan oldin

```bash
docker compose exec api ruff check .
docker compose exec api pytest
docker compose exec api python manage.py makemigrations --check --dry-run
docker compose exec api python manage.py spectacular --validate --fail-on-warn --file /tmp/schema.yaml
cd frontend && npm run gen:api && npm run lint && npm run build   # API yoki frontend o'zgargan bo'lsa
```

Modul tugasa: `backend/README.md` bo'limi, `docs/ROADMAP.md` belgisi va `docs/HANDOFF.md` holatini yangilang.

## Agentlar (`.claude/agents/`)

`django-backend` — backend kodi · `db-architect` — sxema va indekslar (kod yozmaydi) ·
`backend-tester` — pytest · `ui-ux-designer` — dizayn tekshiruvi (kod yozmaydi).
