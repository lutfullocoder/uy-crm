# Uy CRM — handoff (topshirish hujjati)

Holat sanasi: **2026-12-17**. Oxirgi backend commit: `d36991c`.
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

**Backend — MVP + 2- va 3-bosqich to'liq, hisobotlar API tayyor.** 12 ta Django app, 345 ta test (hammasi o'tadi), OpenAPI sxema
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
| `reports` | Faqat ROP: marketing (lid narxi, reklama xarajati jadvali), mijoz portreti, yo'qotishlar, moliya (qarz yoshi, qarzdorlar), KPI (reja/fakt), sotuv prognozi; Excel/PDF eksport + eksport jurnali |

Batafsil qoidalar va endpointlar: [backend/README.md](../backend/README.md).

**Frontend — birinchi to'liq versiya.** React 19 + Vite + TanStack Query + Tailwind v4.
Sahifalar: Dashboard, Lidlar (kanban + ro'yxat), Lid kartasi, Mijozlar, Vazifalar, Kalendar, Uylar (shaxmatka),
Shartnomalar, To'lovlar, Hisobotlar (6 ta hisobot + Excel/PDF), Chat (bo'sh holat), Sozlamalar (ROP). Ikki dizayn tekshiruvidan o'tgan
([DESIGN.md](../frontend/DESIGN.md), [DESIGN_REVIEW.md](../frontend/DESIGN_REVIEW.md)).
Batafsil: [frontend/README.md](../frontend/README.md).

## 3. Hozir jarayonda bo'lgan ish

- **Ko'p voronka va ko'p kompaniya (17.12.2026, B12).** Har kompaniya (uy, kurs, savdo) — alohida domen, stack va
  baza (bir xil kod). `crm.savdoapp.uz` — hozirgi kurs kompaniyasi, ma'lumotlariga tegilmaydi.
  - **1-bosqich tayyor:** bir kompaniyada bir nechta voronka (backend README «Voronkalar»): Lidlar sarlavhasida
    almashtirgich (`?pipeline=`), Sozlamalar → Voronka'da ro'yxat, «Voronka qo'shish» (shablon/nusxa/bo'sh) va
    voronka sozlamasi (nomi, jamoa, o'chirish), Maydonlar'da voronkaga bog'lash, lid kartasida «Boshqa voronkaga
    ko'chirish». Migratsiya `configurator.0013` faqat 2 ta M2M jadval qo'shadi.
  - **2-bosqich tayyor:** forma va Meta sahifasida yo'nalish — voronka, kirish etapi, mas'ul (navbat yoki aniq
    operator); ro'yxatda «→ Voronka → Etap · Xodim». Migratsiya `integrations.0003` — 4 ta nullable ustun.
  - **3-bosqich tayyor:** Google Sheets — forma turi «Google Sheets», ustunlarni moslash, tayyor Apps Script
    (paketli `rows/` endpoint, takror qator yo'q). Migratsiya `integrations.0004` (`channel` sukut `site`).
    Haqiqiy Google jadvalida hali sinalmagan (lokal manzilga Google yeta olmaydi).
  - **4-bosqich tayyor:** `deploy/new-company.sh <nom> <domen> <soha>` — alohida compose loyihasi
    (`docker-compose.company.yml`: nginx'siz, api `127.0.0.1:<port>` va `savdo-proxy` tarmog'ida), `.env.<nom>`
    tasodifiy kalitlar bilan, `setup_company` (shablon + birinchi ROP, faqat bo'sh bazada). Asosiy stack
    konfiguratsiyasi o'zgarmagan (sukut qiymatlar). Batafsil: [MULTI_COMPANY.md](MULTI_COMPANY.md).
  - **5-bosqich serverda bajarildi (22.12.2026):** umumiy Caddy (`deploy/proxy/`), nginx'ning TLS'siz rejimi
    (`docker-compose.proxy.yml`), lokal sinovdan o'tgan. Qadamlar, tekshirish va qaytarish —
    [PROXY_PLAN.md](PROXY_PLAN.md). Egasi bajaradi; avval: server savdoapp serveri bilan bir xilmi (0-band).
    Vercel host rewrite kerak bo'lmadi: yangi kompaniya frontendi o'z nginx'idan beriladi (22.12.2026).
  - **Ochiq (db-architect tavsiyasi):** `Lead(stage, pipeline)` kompozit FK (RunSQL, `NOT VALID` + `VALIDATE`).
  - **«Sdelkalar» menyusi (24.12.2026):** chap menyuda «Lidlar» o'rniga — ostida voronkalar va ochiq lidlar soni
    (`leads/pipeline-counts`), «Voronka qo'shish» (`components/PipelineNav.tsx`, nom — `lib/pipelines.ts`). «+ Lid» va
    Excel import endi ochiq turgan voronkaga tushadi. Production'da (24.12.2026, `f249cd7`,
    ikkala kompaniya); qaytarish image'lari `uy-crm-rollback-*`, `uycrm-rollback-*` `:20261224`.
  - **Voronkalar paneli va hisobotlarda voronka tanlovi (24.12.2026):** voronkalar endi menyu yonidan ochiladi
    (`PipelineNav`, hover va bosish). Ish stoli/Hisobotlarda `?pipeline=`; tanlanmasa — voronkalar kesimi
    (`funnel.pipelines`, `forecast.pipelines`). Voronka tanlansa reja va reklama xarajati ko'rsatilmaydi (bo'linmaydi).
    Raqamdan ro'yxatga `/leads?view=list&pipeline=all`. Production'da
    (24.12.2026, `d9ed7d2`, ikkala kompaniya); qaytarish image'lari `*-rollback-*:20261224b`.
  - **Qish bezagi (24.12.2026, DESIGN.md §10):** 1-dekabr – fevral oxiri qor (`components/Snow.tsx`, `lib/winter.ts`);
    o'chirgich profil menyusida, har brauzerda alohida. Faqat frontend. Qor butun ekranda doimiy
    (buyurtmachi: menyu fonidagisi ko'rinmadi); `uycrm` serverida hali eski, siyrak ko'rinishi.

- **Universal CRM (15.12.2026, [UNIVERSAL.md](UNIVERSAL.md)).** Tizim istalgan sotuv bo'limiga moslashadi (B8).
  - **Tayyor:**
    - kvartirasiz sotuv (`Sale.title` — nima sotildi, summa qo'lda; mahsulot katalogi olib tashlandi, B11);
    - lid kartasida "Sotuv → + Sotuv", etap oynasida "Kvartira | Boshqa";
    - shartnoma va bo'lib to'lash kvartirasiz sotuvdan;
    - kunlik hisobotdagi tushum sotuv yozuvidan (B9).
    - Ko'chmas mulk moduli (`realty_enabled`) va soha shablonlari: `apply_preset kurs --dry-run`.
  - **Navbatda:**
    - shablonni Sozlamalardan tanlash;
    - Uchrashuv va Shartnoma modullari;
    - hisobotlar "nima sotildi" kesimida.
- **UI/UX redizayn ([redesign/PLAN.md](redesign/PLAN.md)).**
  - **Tayyor:**
    - 0–6 bo'laklar (komponentlar, guruhli menyu, lidlar ro'yxati, lid kartasidagi "Keyingi" vazifa);
    - **yangi vizual tizim (15.12.2026, buyurtmachi):** indigo accent, neutral palitra, och/to'q rejim tokenlari
      `index.css` da, ramkali ilova qobig'i, `page-container`, umumiy `SegmentedControl` hamma sahifada;
    - Ish stoli qayta tuzildi: 4 asosiy ko'rsatkich, "Diqqat talab qiladi", voronka, oylik reja, "Batafsil" tablari;
    - vazifalar, kanban kartasi, lid kartasi sarlavhasi, login, hisobotlar (StatGrid), sozlamalar (chap menyu).
  - **Qolgan:**
    - Shaxmatka filtr qatori, Uchrashuvlar hafta grid'ini sayqallash;
    - shartnoma/to'lov ro'yxatlarini `DataTable` ga o'tkazish (PLAN 9-bo'lak).
- **Telegram:** botga faqat kunlik hisobot (B10).

- **TZ v2 (pishiriq kursi sotuvi, 15.12.2026, repoda yo'q) — bo'limlar tartibida qilinmoqda.** To'lov endi
  sotuv yozuvidan hisoblanadi (B9). Karta maydonlari (`paid_amount`, `pay_method`) ma'lumot uchun qoladi. **1-bo'lim (lid kirishi) tayyor:** formada chet el raqami ham qabul qilinadi,
  tanilmagan raqam "Raqamni tekshiring" tegi bilan tushadi (B13, 17.12.2026), forma teglari lidga o'zi qo'yiladi, `telegram` → "Telegram username", takror arizada izoh +
  qo'ng'iroq vazifasi. Navbatda: dashboard pul raqamlari va reyting, botda "Ishni boshladim/tugatdim" va `/online`.

- **Mijoz kartochkasi TZ (2026-12-10, kurs loyihasi namunasi asosida) — Uy CRM'ga mos qismlari qilindi:**
  maydon turlari (uzun matn, summa, telefon, havola, xodim, formula), har maydon uchun rol ruxsati
  (tahrirlaydi / ko'radi / yashirin), yopilgan lidni faqat ROP ochadi, lidni o'chirish va dublikatni birlashtirish
  (ROP), bir vaqtda tahrirlash ogohlantirishi (409), karta/lenta 10 soniyada yangilanadi, lenta filtri va voqealarni
  guruhlash, qo'ng'iroqda raqam tanlash + tugagach natija oynasi + "Qo'ng'iroq" vazifasini avtomatik yopish +
  urinishlar soni, fayllarni sudrab tashlash, Ctrl+V bilan rasm, PDF ko'rish. Kursga xos etap va maydonlar
  kodga yozilmadi (ROP sozlamada kiritadi). Olinmagan: ofis menejeri to'lov etaplaridagi hamma lidni ko'rishi
  (TZ ochiq savoli), "to'liq to'lov" etapini taklif qilish (kursga xos).
- **Production:** frontend Vercel'da (`crm.savdoapp.uz`), backend Eskiz VPS'da (`api.savdoapp.uz`,
  `docker-compose.prod.yml`). Serverda yangilash: `git pull` va `docker compose --env-file .env.prod up -d --build` (**`-f` siz**).

- **Hisobotlar moduli tayyor:** backend `apps/reports` (14 test; dashboard raqamlari bilan mosligi testda) va
  frontend "Hisobotlar" sahifasi — 6 tab (Marketing, KPI, Moliya, Yo'qotishlar, Mijoz portreti, Prognoz), Excel
  va PDF tugmalari, Marketing tabida "Reklama xarajati" oynasi. ROP sifatida demo ma'lumotda brauzerda ko'rilgan.
  PDF — reportlab + DejaVu Sans (repoda, `apps/reports/fonts`). Qolgani: dizayn tekshiruvi (`ui-ux-designer`).

- Frontend backendning so'nggi API'siga o'tkazildi (commit `36b4d79`): shartnomani bekor qilish, skriptlar,
  teglar soni, kartadan teg yaratish, shaxmatka popup'ida bron/sotuv. Lint va build toza.
- **Brauzerda sinaldi (2026-12-09, demo ma'lumot, Playwright):** operator va ofis menejeri har sahifani ochadi —
  konsol xatosi va 4xx/5xx yo'q; ruxsatsiz sahifalar (Hisobotlar, Sozlamalar, operatorga Shartnoma/To'lov/Kalendar)
  ish stoliga qaytaradi. Oqimlar ishladi: ROP skript saqlaydi → operator kartada "Skript" panelida ko'radi;
  operator kartadan yangi teg qo'shadi va izoh yozadi; ofis menejeri bekor qilish so'rovini yuboradi → ROP ko'radi
  va rad etadi. Telefon ekranida faqat ROP va hisobotlar ko'rilgan.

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
8. Frontend proxy orqali ishlaydi (backendda CORS yo'q). Productionda bitta domen ostida nginx —
   `docker-compose.prod.yml`, qo'llanma [deploy/README.md](../deploy/README.md).

- **Production 22.12.2026:** backend serverda `6fa6093` ga yangilandi (migratsiyalar configurator 0013, integrations 0003 va
  0004 qo'llandi). Forma telefoni tuzatishining eski commitsiz patchi serverda `git stash` da turibdi, u `main` da bor.
  Yangilash oldidagi zaxira: serverda `backups/oldin-yangilash-*.dump`; eski image'lar: `uycrm-rollback-api|nginx:20261222`.
- **Ikkinchi kompaniya (uycrm):** savdoapp boshqa serverda, demak Docker'dagi Caddy rejasi amal qiladi; DNS `uycrm-api` tayyor.
  **22.12.2026: PROXY_PLAN 1- va 2-qadam bajarildi.** `uycrm` stack'i ochildi (uy shabloni, ROP bor), 80/443 — Caddy'da
  (`savdo-proxy`), certbot to'xtatilgan. Manzil: **`https://uycrm.savdoapp.uz`** —
  frontend ham, API ham shu serverdan, Vercel'siz (`uycrm-api.savdoapp.uz` ham ishlaydi). `crm.savdoapp.uz` Vercel'da qoladi.
- **⚠️ Asosiy kompaniyani yangilash endi `-f` SIZ:** `git pull && docker compose --env-file .env.prod up -d --build`.
  Eski `-f docker-compose.prod.yml` buyrug'i 80/443 uchun Caddy bilan to'qnashadi va saytni to'xtatadi.

## 7. Keyingi qadam

1. ROADMAP A tugadi (qo'shimcha maydonlar, telefoniya UI, fayllar, ommaviy amallar, lid importi). TZ bilan farqlar
   ro'yxatidan qolganlari: vazifa yopilgach yangi vazifa so'rash, vazifalar kalendari, uchrashuvni sudrash, dashboard
   plitkalarini sozlash, shaxmatka maydon/qavat filtri, robot konstruktori, rus tili. onlinePBX webhook maydon nomlarini haqiqiy akkauntda
   bir marta tekshirish kerak (backend/README «Telefoniya»).
2. Production: to'plam tayyor va lokal sinovdan o'tgan (nginx + HTTPS, gunicorn, Celery, zaxira va tiklash,
   login limiti, health, CI). Qolgani — [DEPLOYMENT.md](DEPLOYMENT.md) dagi ❗ bandlar: Meta token va pasportni
   shifrlash, ROP uchun 2FA, fayllarni S3 ga, audit jurnali, Sentry; zaxirani serverdan tashqariga ko'chirish.
   Server joyi (Q1) mijoz javobini kutmoqda.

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
