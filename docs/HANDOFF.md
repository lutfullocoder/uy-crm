# Uy CRM — handoff (topshirish hujjati)

Holat sanasi: **2026-12-09**. Oxirgi backend commit: `d36991c`.
Bu hujjat loyihani yangi dasturchi yoki yangi Claude sessiyasi davom ettira olishi uchun yozilgan.

## 1. Loyiha nima

Uy-joy quruvchi kompaniya uchun sotuv CRM'i. Manba — `Uy CRM TZ.pdf` (07.12.2026, o'zbek tilida; repoda yo'q).
Uch rol:

| Rol | Kod | Nima qiladi |
|---|---|---|
| Operator | `operator` | Lid bilan qo'ng'iroqda ishlaydi, uchrashuvga yozadi. Faqat o'z lidlarini ko'radi |
| Ofis menejeri | `office_manager` | Uchrashuv o'tkazadi, bron, sotuv, shartnoma, to'lov kiritadi. O'z mijozlarini ko'radi |
| ROP (sotuv bo'limi boshlig'i) | `rop` | Hamma narsani ko'radi, sozlaydi, tasdiqlaydi |

Repo: https://github.com/lutfullocoder/uy-crm (`main` shoxchasi).

## 2. Hozir nima tayyor

**Backend — MVP + 2- va 3-bosqich to'liq.** 11 ta Django app, 295 ta test (hammasi o'tadi), OpenAPI sxema
ogohlantirishsiz (`spectacular --validate --fail-on-warn`).

| Modul | Nima bor |
|---|---|
| `accounts` | JWT login, 3 rol, jamoalar, xodimni o'chirish (lidlarini boshqaga o'tkazib) |
| `configurator` | Voronka, etaplar (shartlari bilan), qo'shimcha maydonlar, manba/sabab ro'yxatlari, teglar, vazifa turlari, suhbat skriptlari, umumiy sozlamalar |
| `crm` | Lid, mijoz, telefon normalizatsiya, takror raqam ("Qaytgan"), etapga o'tish qoidalari, filtrlar, kanban summary, teglar soni |
| `activity` | Vazifalar, izohlar (pin, @mention, tahrir tarixi, fayl), lid lentasi |
| `meetings` | Ofis menejeri ish jadvali, bo'sh soatlar, uchrashuv (bazada ustma-ust qulf), Keldi/Kelmadi/Ko'chirish |
| `realty` | Loyiha → blok → podyezd → kvartira, shaxmatka, Excel import, bron (qulf, muddat), sotuv, bekor qilish (ROP tasdig'i) |
| `automation` | Lid taqsimlash (round-robin, ish vaqti), bildirishnomalar (tizim + Telegram), eslatmalar va kechikish |
| `integrations` | Sayt formasi (token, throttle), Meta lid formalari (webhook + Graph API), Telegram bot |
| `telephony` | onlinePBX webhook, qo'ng'iroqlar jurnali, javobsiz → vazifa, kartadan qo'ng'iroq |
| `dashboard` | Lid/vazifa/qo'ng'iroq/voronka/sotuv/moliya/yo'qotish bloklari, xodimlar reytingi, oylik reja, kunlik hisobot |
| `contracts` | Shartnoma (raqam ketma-ketligi), to'lov grafigi, Word shablondan hujjat, to'lovlar (chek + ROP tasdig'i), qarzdorlik, eslatmalar |

Batafsil qoidalar va endpointlar: [backend/README.md](../backend/README.md).

**Frontend — birinchi to'liq versiya.** React 19 + Vite + TanStack Query + Tailwind v4.
Sahifalar: Dashboard, Lidlar (kanban + ro'yxat), Lid kartasi, Mijozlar, Vazifalar, Kalendar, Uylar (shaxmatka),
Shartnomalar, To'lovlar, Hisobotlar (hozircha xodimlar reytingi), Chat (bo'sh holat), Sozlamalar (ROP). Ikki dizayn tekshiruvidan o'tgan
([DESIGN.md](../frontend/DESIGN.md), [DESIGN_REVIEW.md](../frontend/DESIGN_REVIEW.md)).
Batafsil: [frontend/README.md](../frontend/README.md).

## 3. Hozir jarayonda bo'lgan ish

- **Frontend yangi backend imkoniyatlariga o'tkazilmoqda** (commit `d36991c` dagi o'zgarishlar).
  Vazifa ro'yxati — [frontend/BACKEND_TODO.md](../frontend/BACKEND_TODO.md) boshidagi jadval:
  tiplarni qayta yaratish (`npm run gen:api`), shartnomani bekor qilish tugmasi, shaxmatka popup'ida bron/sotuv,
  skriptlar, teglar soni, kartadan teg yaratish, `has_future_task`. Ish `frontend/` papkasida commit qilinmagan
  holda turgan bo'lishi mumkin — avval `git status` ni ko'ring, `npm run lint && npm run build` o'tsa commit qiling.
- **Operator roli brauzerda sinalmagan.** Sahifalar faqat ROP sifatida ko'rilgan.

## 4. Ishga tushirish (qisqa)

```bash
docker compose up -d --build
docker compose exec api python manage.py seed_defaults --demo
cd frontend && npm install && npm run dev
```

- Frontend: http://localhost:5173 · API: http://localhost:8000/api/ · Swagger: http://localhost:8000/api/docs/
- Demo xodimlar: `rop`, `operator`, `ofis` (parol `backend/README.md` da, faqat lokal).

To'liq yo'riqnoma: [DEVELOPMENT.md](DEVELOPMENT.md).

## 5. Ish tartibi (kelishilgan)

- Hamma narsa **`main`ga** commit va push qilinadi. Shoxcha (branch) ochilmaydi.
- Har modul alohida commit: kod + migratsiya + testlar + README bo'limi. Commit xabari o'zbekcha, `modul: nima qilindi`.
- Kod izohlari, xato xabarlari, hujjatlar — **o'zbek tilida** (lotin).
- Backend o'zgarsa: `pytest`, `makemigrations --check`, `spectacular --validate --fail-on-warn` — uchalasi toza bo'lsin.
- Frontend o'zgarsa: `npm run lint && npm run build`.
- API o'zgarsa frontendda `npm run gen:api`. Frontendga backenddan kerak narsalar `frontend/BACKEND_TODO.md` ga yoziladi.
- Dizayn qarorlari faqat `ui-ux-designer` agenti orqali `frontend/DESIGN.md` ga.
- **Maxfiy ma'lumotlar** faqat `.env` da (gitga tushmaydi). Parol, token, kalitni hujjat yoki kodga yozmang.

Claude Code agentlari (`.claude/agents/`): `django-backend`, `db-architect`, `backend-tester`, `ui-ux-designer`.
Qachon qaysi biri — [../PLAN.md](../PLAN.md) §4.

## 6. Bilish kerak bo'lgan nozik joylar

1. **Ko'rinish doirasi har doim serverda.** Yangi endpoint yozganda querysetni `crm.services.visible_leads(user)`
   (yoki `visible_contracts`, `visible_sales`, `visible_tasks`) orqali toraytiring. Aks holda operator begona lidni ko'radi.
2. **Etap faqat `POST /leads/{id}/move/` orqali** o'zgaradi — shartlar (`task`, `note`, `meeting`, `booking`, `sale`,
   majburiy maydonlar) `crm.services.move_lead` da tekshiriladi.
3. **Modullar orasidagi bog'lanish hook'lar orqali:** `crm.services.EVENT_HOOKS` (masalan, sotuv bekor bo'lsa
   shartnoma ham bekor), `INTAKE_HOOKS` (yangi lid → taqsimlash). Har app o'zini `AppConfig.ready()` da ro'yxatdan o'tkazadi.
4. **Poyga (race) holatlari** baza qulflari bilan yopilgan: bron (`UNIQUE ... WHERE active`), uchrashuv (exclusion
   constraint + ofis menejeri qatorini `select_for_update`), shartnoma raqami, to'lov, taqsimlash. Bu joylarni
   o'zgartirsangiz parallel testlarni ham ishga tushiring.
5. **Pul** — `Decimal`, shartnoma valyutasida qoladi, kurs bo'yicha qayta hisob yo'q.
6. **onlinePBX maydon nomlari** uchinchi tomon manbalaridan olingan — haqiqiy akkauntda tekshirilmagan.
7. **Meta sahifa tokeni** bazada ochiq saqlanadi — productiondan oldin shifrlash kerak.
8. Frontend proxy orqali ishlaydi (backendda CORS yo'q). Productionda bitta domen ostida nginx kerak.

## 7. Keyingi qadam

1. Frontend TODO o'tkazishni tugatish va commit qilish (3-bo'lim).
2. **Hisobotlar moduli** (Excel/PDF eksport, marketing — lid narxi, mijoz portreti, sotuv prognozi).
3. Productionga tayyorlash — [DEPLOYMENT.md](DEPLOYMENT.md).

To'liq reja: [ROADMAP.md](ROADMAP.md). Ochiq savollar: [DECISIONS.md](DECISIONS.md) oxirida.

## 8. Hujjatlar xaritasi

| Hujjat | Nima uchun |
|---|---|
| [HANDOFF.md](HANDOFF.md) | Shu fayl — holat va boshlash nuqtasi |
| [ROADMAP.md](ROADMAP.md) | Qolgan ishlar, bosqichlar, tayyorlik shartlari |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Tuzilma, ma'lumot modeli, modullar aloqasi |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Lokal muhit, buyruqlar, test, yangi modul qo'shish |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Productionga chiqarish ro'yxati, muhit o'zgaruvchilari |
| [DECISIONS.md](DECISIONS.md) | Qabul qilingan qarorlar va ochiq savollar |
| [../PLAN.md](../PLAN.md) | Dastlabki ish rejasi (tarixiy) |
| [../backend/README.md](../backend/README.md) | Backend modullari, biznes qoidalari, endpointlar |
| [../frontend/README.md](../frontend/README.md) | Frontend tuzilmasi va buyruqlari |
| [../frontend/DESIGN.md](../frontend/DESIGN.md) | Dizayn tizimi (tokenlar, komponentlar) |
| [../frontend/BACKEND_TODO.md](../frontend/BACKEND_TODO.md) | Frontend ↔ backend kelishuvlari |
