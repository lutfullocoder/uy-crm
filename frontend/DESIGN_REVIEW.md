# Uy CRM — dizayn tekshiruvi

## 2026-12-09 — Hisobotlar sahifasi (ROP; kod + ekran rasmlari 1440px va 390px, to'q rejim)

Format: `[muhim|o'rta|kichik] sahifa — muammo — fayl:qator — tuzatish`. Yangi qoidalar: DESIGN.md §7 "Hisobotlar".

### TZ'ga zid / uslubdan chetga chiqish
- [muhim] Hisobotlar — raqamlar bosilmaydi (TZ: "har raqam bosilsa o'sha lidlar ro'yxati"); KPI'da faqat ism → ish stoli — `reports/common.tsx:30` `Stat`, `:47` `Table`, `:91` `CountBars`; `KpiTab.tsx:45,62`; `LossesTab.tsx:14,19-28`; `MarketingTab.tsx:21-24` — `Stat`/`Col`/`CountBars` ga ixtiyoriy `to`; lidlar soni katagini `Link text-primary-text` (`DashboardPage` `leads()` kabi `/leads?view=list&created_from…&responsible|source|loss_reason=`); filtr API'da yo'q bo'lsa `BACKEND_TODO.md` ga.
- [o'rta] Hisobotlar — plitka raqami `text-lg` (18px), Ish stoli `Tile` — `text-kpi` (32px, TZ) — `reports/common.tsx:34` — son uchun `text-kpi`, pul uchun `text-lg` qoladi.
- [o'rta] Hisobotlar — hisoblangan davr sanasi ko'rsatilmaydi (Ish stolida bor), "Oy" qaysi oraliq ekani noma'lum, eksport fayli bilan solishtirib bo'lmaydi — `ReportsPage.tsx:97-132` — filtr qatori oxiriga `text-xs text-muted tabular-nums` "from — to" (API javobida `period` yo'q bo'lsa `BACKEND_TODO.md`).
- [o'rta] Hisobotlar — davr segmenti `h-8` maxsus tugma, Ish stolida `btn` (h-10) — `ReportsPage.tsx:104`, `reports/common.tsx:127` `Toggle` — `btn shrink-0 px-4` + faol `bg-primary font-semibold text-white`.
- [o'rta] Yo'qotishlar — 0 bo'lsa 5 ta bo'sh karta, nima qilish kerakligi yo'q (TZ: bo'sh ekranda nima qilish yoziladi) — `LossesTab.tsx:12-43` — `d.total===0` bo'lsa bitta `Empty hint="Davrni kengaytiring yoki xodim filtrini olib tashlang"`; plitka grid `md:grid-cols-4` 2 plitka bilan yarim bo'sh — `md:grid-cols-2`.
- [o'rta] Mijoz portreti — to'ldirilmagan har maydon alohida katta karta (rasmda 8+ ta "Hech kimda to'ldirilmagan") — `PortraitTab.tsx:64-66` — bo'sh maydonlarni bitta qatorga yig'ish: "To'ldirilmagan: Yoshi, Maqsad…" + Sozlamalar → Maydonlar havolasi.
- [kichik] Jadval bo'sh holati faqat matn — `reports/common.tsx:55` — `Empty hint` (masalan Marketing: "Reklama xarajatini kiriting" + tugma).

### Accessibility
- [muhim] Prognoz — namuna izohi `text-warning` (`#F2B233`); och rejimda oq panelda 1.8:1 — `ForecastTab.tsx:37` — `text-warning-text`; `sample===0` bo'lsa sariq emas, "—".
- [muhim] Hamma jadval — gorizontal scroll konteyneri klaviatura bilan surilmaydi, "Manba + kampaniya" 1440px da ham o'ng ustunlar kesiladi, belgisi yo'q — `reports/common.tsx:58` — `tabIndex={0} role="region" aria-label`, birinchi ustun `sticky left-0 bg-panel`, o'ng chetga ichki soya.
- [o'rta] Tablar — `role="tab"` bor, lekin `aria-controls`/`tabpanel`/strelka navigatsiyasi yo'q (yarim ARIA naqsh) — `ReportsPage.tsx:83-95,139` — to'liq naqsh (roving `tabIndex`, ←/→) yoki rolni olib tashlab `aria-current="page"` (Sozlamalar kabi); telefonda faol tab ko'rinmaydi ("Yo'q…" kesilgan) — `scrollIntoView`.
- [o'rta] Prognoz — ehtimol izohi faqat `title` da (teginish/klaviaturada ko'rinmaydi) — `ForecastTab.tsx:35` — izohni ustun sarlavhasi ostiga yoki `Tooltip`.
- [o'rta] Plitka izohi `truncate` bilan kesiladi ("Sotuv narxi: $232 · 3 48…"), to'liq matn hech qayerda yo'q — `reports/common.tsx:35`, `MarketingTab.tsx:56` — `title={hint}` yoki `line-clamp-2`; pul izohini alohida qatorga.
- [o'rta] Reklama xarajati — ikonka-tugmalar `btn-ghost p-2` + 14px ikonka = 30px kenglik (DESIGN: ≥40), `aria-label` qaysi yozuv ekanini aytmaydi — `AdSpendDialog.tsx:110-117` — `size-10 p-0`, ikonka 16, ``aria-label={`Tahrirlash: ${s.source_name}`}``.
- [kichik] Bo'lim sarlavhasi `h3` (h1 dan keyin h2 yo'q) — `reports/common.tsx:22` — `h2`.
- [kichik] Filtr almashganda eski ma'lumot jim turadi (`keepPreviousData`), yangilanayotgani bildirilmaydi — `api/reports.ts:53`, tablar — `isPlaceholderData` da `aria-busy opacity-60`.
- [kichik] Reklama xarajati formasi — majburiy maydonlarda `*` yo'q — `AdSpendDialog.tsx:57,71` — yorliqqa `*`.

### Qolganlari
- [kichik] Marketing — manba nomi va "Sotuv summasi" sarlavhasi 2 qatorga sinadi — `reports/common.tsx:63,71` — `th` va birinchi ustunga `whitespace-nowrap`.
- [kichik] Moliya/KPI — havolalar bir xil emas: "Shartnoma" `text-primary-text`, "Mijoz" va xodim ismi rangsiz — `FinanceTab.tsx:68`, `KpiTab.tsx:39` — hammasiga `text-primary-text hover:underline`.
- [kichik] Prognoz — har qatorda "(summasi bor: N)" takrori — `ForecastTab.tsx:29` — alohida "Summasi bor" ustuni; davr segmenti yo'qligi tushuntirilmagan — "Hozirgi holat" yorlig'i.
- [kichik] Eksport — matn "Tayyorlanmoqda…" ga almashib tugma kengayadi — `ReportsPage.tsx:75-80` — `min-w-28`, ikonka o'rniga `Spinner`, `aria-busy`; muvaffaqiyat toast.
- [kichik] Yuklanish — qator-skeleton, sahifa shakliga mos emas — tablarda `Skeleton lines={6}` — plitka+jadval skeleti (`PageLoader variant="cards"`).
- [kichik] Oraliq — KPI `space-y-2`, boshqa tablar `space-y-4`; `CountBars` `h-1.5` — `KpiTab.tsx:32`, `common.tsx:105` — `space-y-4`, `h-2`.
- [kichik] Mijoz portreti — rasmda Toggle to'liq kenglikda (kodda `w-fit`) — `PortraitTab.tsx:35` — brauzerda qayta tekshirish.

## 2026-12-08 — qayta tekshiruv (tuzatishlardan keyin; kod + brauzer: 1440px va mobil 375px, to'q va och rejim, ROP roli)

Format: `[muhim|o'rta|kichik] sahifa — muammo — fayl/komponent — tuzatish`. Asosiy tugma `#2671D9`/`#1D5FBF` — buyurtmachi qarori, topilma emas.
DESIGN.md §1 tuzatildi: `faint` (`#8C9DB0`/`#5F6E7E`), `success-text` och `#1B7A43`, yangi `danger-solid` (`#D93A40`/`#C9353A`), `neutral` ustida `text-text`, `primary-hover` jadvalda `#1D5FBF`.

### Oldingi 18 ta "muhim" holati — 12 tuzatilgan, 6 qisman, 0 ochiq

- tuzatilgan — To'q ish muhiti sukut, och rejim `data-theme="light"` (`index.html` birinchi chizishdan oldin) — `src/index.css`.
- tuzatilgan — TZ rang tokenlari (`success/warning/danger/neutral`, `card-*`, `accent`, `stage`) — `src/index.css`.
- tuzatilgan — Xom `slate-*/red-*/green-*` yo'q (faqat avatar palitrasi va sozlamalardagi rang tanlagich sukuti) — barcha `.tsx`.
- tuzatilgan — Menyu TZ tartibida, "Ish stoli/Uchrashuvlar/Shaxmatka" nomlari — `Layout.tsx` `NAV` (rollar bo'yicha ko'rinish — yangi topilma pastda).
- qisman — Menyudagi qizil belgilar bor, lekin ROP uchun "Vazifalar" faqat o'z vazifalarini sanaydi: brauzerda Ish stoli "Muddati o'tgan 2", menyuda belgi yo'q — `Layout.tsx` `useBadges`.
- qisman — Lid kartochkasi 3 ustun + TZ ranglari bor; o'ng ustunda "Qisqa ma'lumot" va "Skript" tugmalari yo'q — `LeadPage.tsx` `RAIL`.
- tuzatilgan — Takror raqam qizil bloki (mijoz, etap, mas'ul, havola) — `lead/DuplicateWarning.tsx` (demo ma'lumotda takror yo'q, faqat kodda tekshirildi).
- qisman — Sariq eslatma va vazifa doirasi bor (natija majburiy — TZ 154-qator bilan mos); lekin chap ustundagi "Ochiq vazifalar" bloki xuddi shu holatni qizil ko'rsatadi — `lead/QuickInfo.tsx:73`.
- tuzatilgan — Teg chiplari, "+ teg", Enter/×/Esc — `lead/TagEditor.tsx`.
- tuzatilgan — Vazifalar 3 ustun (telefonda 3 tab), rangli chiziq va son — `TasksPage.tsx`.
- qisman — Filtr 3 ustunli; o'ng ustunda teglar sonisiz (TZ: "teglar va ularning soni") — `leads/FiltersPanel.tsx` — teg yonida `tabular-nums text-muted` son; API kerak bo'lsa `BACKEND_TODO.md` ga `/leads/summary/?by=tag`.
- tuzatilgan — Kanban kartada vazifa holati chizig'i (qizil/yashil/kulrang/sariq) va 3 teg + "+N" — `leads/LeadMiniCard.tsx`.
- tuzatilgan — Inter yuklanadi (`@fontsource-variable/inter`) — `src/index.css:1`.
- qisman — Shaxmatka: bo'sh/bron to'q matn bilan tuzatildi; sotilgan to'q rejimda oq/`#E5484D` 3.9:1, "sotuvda emas" och rejimda oq/`#A9B4C0` 2.1:1 — `lib/realty.ts` (pastda).
- tuzatilgan — Joriy etap `bg-stage text-on-stage` + `accent` tag chiziq + `aria-current="step"` — `LeadPage.tsx`.
- tuzatilgan — Fokus halqasi: global `:focus-visible` + `btn` ring — `src/index.css`.
- tuzatilgan — `text-slate-400` yo'q, ikkinchi darajali matn `muted` (to'q 6.8:1, och 5.5:1); `faint` faqat placeholderda (token qiymati DESIGN.md da tuzatildi).
- qisman — `.btn*` telefonda 44px, etap tugmalari `h-11`, vazifa doirasi 44px; `.btn` bo'lmagan boshqaruvlar hali kichik: filtr `Chip` `h-8` va presetlar `h-9` (`FiltersPanel.tsx`), teg chipi `h-7` va × 24px (`TagEditor.tsx`), muddat presetlari `py-1` (`Composer.tsx`), Shartnomalar/To'lovlar segmentlari `py-1` (`ContractsPage.tsx:37`, `PaymentsPage.tsx:41`), Sozlamalar tablari `py-2` — telefonda `min-h-11`.

Ma'lum ochiq bandlar (frontend ro'yxati) — hammasi hali ochiq: `window.confirm` 8 joyda; skeleton yo'q (to'liq yuklanishda 2–3 s bo'sh ekran + spinner); `Empty`da amal va `ErrorBox`da "Qayta urinish" yo'q (faqat Chat'da tugma bor); Uchrashuvlar soatlik to'r va sudrash yo'q; dashboard plitkalarini tartiblash yo'q; dialogda focus trap yo'q; kanban klaviatura bilan ko'chirilmaydi; matnlar kodda; logotip "U" harfi; Shaxmatka yon panel o'rniga oyna, planirovka rasmi yo'q.

### Yangi topilmalar — TZ'ga zid

- [muhim] Lidlar (kanban) — ustun sonlagichi to'q rejimda o'qilmaydi: `bg-stage text-text` = `#E8EEF4` / `#FFC861` ≈ 1.3:1 (brauzerda raqam ko'rinmaydi; och rejimda tasodifan ishlaydi) — `pages/leads/Kanban.tsx:50` — `text-on-stage`.
- [muhim] Lid kartochkasi — o'ng tugmalar ustunida TZ 13 talab qilgan "Qisqa ma'lumot" va "Skript" yo'q (hozir Qo'ng'iroq, Uchrashuv, Kvartira, To'lov); Sozlamalarda skript tahriri ham yo'q (TZ: ROP tahrirlaydi, xodim o'qiydi) — `LeadPage.tsx` `RAIL`, `SettingsPage.tsx` `TABS` — `RAIL` boshiga `info` (Info ikonka, QuickInfo qisqasi) va `script` (FileText, skript + e'tirozlar `SidePanel`da); Sozlamalarga "Skript" tab; API yo'q bo'lsa `BACKEND_TODO.md` ga `/config/scripts/`.
- [muhim] Rollar — TZ: Uchrashuvlar va To'lovlar faqat ofis menejeri + ROP; hozir operatorga ham menyuda ko'rinadi va marshrut himoyasiz (Shartnomalar ham) — `components/Layout.tsx` `NAV`, `App.tsx` — `roles: ['office_manager','rop']` va `<RequireAuth roles={…}>` (`/calendar`, `/payments`, `/contracts`).
- [o'rta] Lid kartochkasi — "Ochiq vazifalar"da vazifa yo'q holati qizil `bg-danger/15` (TZ: sariq) va o'rtadagi sariq eslatmani takrorlaydi — `lead/QuickInfo.tsx:73` — blokni olib tashlash yoki `bg-warning/15 text-warning-text` + bosilsa `openComposer('task')`.
- [o'rta] Lid kartochkasi — TZ 13 bloklari yo'q: Fayllar (pasport, shartnoma, chek), Statistika (bazada necha kun, etap o'zgarishlari, izoh/vazifa soni), etap chizig'ida voronka nomi; Mas'ul chap ustun tepasida emas, ro'yxat o'rtasida — `lead/QuickInfo.tsx`, `LeadPage.tsx` — Mas'ulni birinchi qatorga, "Fayllar" va "Statistika" `card` bloklari chap ustun oxiriga.
- [o'rta] Uchrashuvlar — sahifa sarlavhasi "Kalendar", menyuda "Uchrashuvlar" — `CalendarPage.tsx:61` — `PageHeader title="Uchrashuvlar"`.
- [o'rta] Top bar (TZ: jami son va summa, o'ngda "+ Qo'shish") — Shartnomalar faqat "1 ta" (summa/qoldiq jami yo'q), To'lovlar son/summasiz, Mijozlarda "+ Qo'shish" yo'q — `ContractsPage.tsx`, `PaymentsPage.tsx`, `ClientsPage.tsx` — `PageHeader` ichiga `text-sm text-muted tabular-nums` jami; Mijozlarga `btn-primary` "Qo'shish".
- [o'rta] Kanban — summa 0 bo'lsa ustunda bo'sh qator (eski o'rta topilma, hali ochiq) — `Kanban.tsx:43` — `total || money(0,'USD')`.
- [o'rta] Hisobotlar — faqat Ish stolidagi `StaffTable` takrori; diagramma va eksport (TZ: "Import va eksport — ROP") yo'q — `ReportsPage.tsx` — sotuv/konversiya bo'yicha ustunli diagramma va "Excel" tugmasi (`btn-outline`).

### Yangi topilmalar — Accessibility

- [muhim] To'q rejimda qizil fon + oq matn 3.9:1: menyu belgilari, qo'ng'iroqcha belgisi, sotilgan katak, `btn-danger`, filtr hisoblagichi, "Qarzdorlar" segmenti, Vazifalar "muddati o'tgan" soni — `index.css:103` (`btn-danger`), `Layout.tsx:85`, `NotificationBell.tsx:58`, `lib/realty.ts:5`, `LeadsPage.tsx:80`, `ContractsPage.tsx:38`, `TasksPage.tsx:128` — `index.css` ga `--danger-solid` (to'q `#D93A40`, och `#C9353A`) + `--color-danger-solid`, shu joylarda `bg-danger` → `bg-danger-solid` (chiziq/nuqtalar `danger`da qoladi).
- [muhim] Shaxmatka — "Sotuvda emas" och rejimda oq matn `#A9B4C0` ustida 2.1:1 — `lib/realty.ts:6` — `bg-neutral text-text`.
- [o'rta] `faint` (placeholder) to'qda `panel-2` ustida 3.6:1, ochda 3.9:1; `.lead-scope` maydonlarida 3.9:1 — `index.css` `:root`, `[data-theme="light"]`, `.lead-scope` — `--faint:#8C9DB0` / `#5F6E7E` / lid ichida `#9FB0C2`.
- [o'rta] Och rejimda yashil matn `#1F8A4C` oqda 4.38:1 ("To'langan", "nusxa olindi", natija) — `index.css` `[data-theme="light"]` — `--success-text:#1B7A43`.
- [o'rta] Kanban toast — `bg-panel-2 text-white`: och rejimda oq ustida oq (~1.1:1), `role` yo'q — `Kanban.tsx:146` — `bg-text text-bg` + `role="status"` (umumiy Toast).
- [o'rta] Ko'rinadigan nomsiz tugmalar: "+ Qo'shish" telefonda matni `hidden` va `aria-label` yo'q; lid sarlavhasidagi Qo'ng'iroq/Vazifa/Izoh faqat `title`; "Tiklash", "Tokenni yangilash" faqat `title` — `LeadsPage.tsx:87`, `LeadPage.tsx:103,111,114`, `settings/SimpleListTab.tsx:64`, `settings/IntegrationsTab.tsx:62` — `aria-label`.
- [o'rta] Tanlangan holat e'lon qilinmaydi: Shartnomalar "Hammasi/Qarzdorlar", To'lovlar status tablari, Kalendar "Kun/Hafta", Sozlamalar tablari, Composer "Izoh/Vazifa", filtr presetlari va `Chip` — `ContractsPage.tsx:37`, `PaymentsPage.tsx:40`, `CalendarPage.tsx:71`, `SettingsPage.tsx:57`, `lead/Composer.tsx:42`, `FiltersPanel.tsx:23,59` — `aria-pressed` yoki `role="tablist"`/`role="tab" aria-selected`.
- [o'rta] Hisobotlar/Ish stoli — xodim qatori `<tr onClick>`, klaviatura bilan ochilmaydi — `dashboard/StaffTable.tsx:50` — ism katakchasida `<button>` (yoki `Link`), `tr` dagi `onClick` qoladi.
- [o'rta] Shartnomalar — holat `select` va qidiruv `input` yorliqsiz (faqat placeholder) — `ContractsPage.tsx:41,48` — `aria-label="Holat"`, `aria-label="Shartnoma qidirish"`.
- [kichik] Lid yon paneli ochilganda fokus panelga o'tmaydi, yopilganda tugmaga qaytmaydi — `LeadPage.tsx` `SidePanel` — ochilganda `h2`ga `tabIndex=-1` fokus, yopilganda tetik tugmaga.
- [kichik] Sozlamalar — "Yuqoriga/Pastga/Tahrirlash/Arxivlash" har qatorda bir xil nom — `settings/StagesTab.tsx:32-35` — `aria-label={`${s.name} — yuqoriga`}`.

### Yangi topilmalar — qolganlari

- [o'rta] Telefon, lid kartasi — takror raqam ogohlantirishi, ochiq vazifalar va maydonlar uzun lentadan keyin, eng pastda — `LeadPage.tsx` grid areas — telefonda `DuplicateWarning`ni `rail` dan keyin, lentadan oldin (alohida `[grid-area:dup]`).
- [kichik] Xavfli tugmalar `btn-primary bg-danger hover:bg-danger` — klass to'qnashuvi, hover `primary-hover` ga tushishi mumkin — `DealActions.tsx:77`, `settings/UsersTab.tsx:105`, `settings/StagesTab.tsx:122` — `btn-danger`.
- [kichik] To'lovlar — "Hammasi" tabida bo'sh holat matni " to'lov yo'q" (bo'sh prefiks), nima qilish aytilmaydi — `PaymentsPage.tsx:56` — "To'lov yo'q. To'lov shartnoma oynasidan kiritiladi".
- [kichik] Mijozlar — mijoz bosilsa (bitta lid bo'lsa ham) lidlar ro'yxati ochiladi, qo'shimcha bosish — `ClientsPage.tsx:47` — bitta lid bo'lsa to'g'ridan `/leads/:id`.
- [kichik] Oraliq 8px qoidasidan tashqari: `top-2.5 left-2.5 pl-8` (`ContractsPage.tsx:47-48`), `-right-0.5 -top-0.5 min-w-4` (`NotificationBell.tsx:58`), `rounded` (`IntegrationsTab.tsx:66`) — `top-3 left-3 pl-10`, `rounded-lg`.
- [kichik] Shartnoma oynasi — to'lov grafigida summalar valyutasiz ("1 152.79"), tepadagi kartalarda "$" bor — `components/contracts/ContractDetail.tsx` (grafik jadvali, ~158-qator) — ustun sarlavhasida valyuta ("Summa, $") yoki `moneyExact(s.amount, c.currency)`.


## 2026-12-08 — birinchi tekshiruv (kod + brauzer: 1440px va mobil 375px, ROP roli)

Format: `[muhim|o'rta|kichik] sahifa — muammo — fayl/komponent — tuzatish`. Tokenlar: `frontend/DESIGN.md`.

### TZ'ga zid

- [muhim] Hamma sahifa — to'q ish muhiti yo'q: butun ilova och (`bg-slate-50`, `bg-white`), TZ esa to'q ko'k-kulrangni asosiy qiladi; `dark:` umuman ishlatilmagan — `src/index.css` — DESIGN.md §4 dagi `:root` (to'q) / `[data-theme="light"]` o'zgaruvchilari va `@theme inline` ni kiritish, `body` → `bg-bg text-text`, rejim almashtirgich profil blokiga.
- [muhim] Hamma sahifa — TZ ranglari tokenlarda yo'q: faqat `primary #4C8BF7` va `stage #FFC861` bor; asosiy tugma TZ bo'yicha `#2F80ED`, `#4C8BF7` esa faqat kartochkadagi faol chiziq; success/warning/danger o'rniga Tailwind `green-500/amber-400/red-500` — `src/index.css`, `lib/realty.ts`, barcha `text-red-500`/`bg-green-50` joylari — `--color-primary:#2F80ED`, `accent:#4C8BF7`, `success/warning/danger/danger-text/neutral` tokenlarini qo'shib, `red-*/green-*/amber-*/slate-*` ni tokenlarga almashtirish.
- [muhim] Hamma sahifa — xom `slate-*` ranglar (har faylda) tokensiz, shuning uchun rejim almashtirib bo'lmaydi — `components/ui.tsx`, `Layout.tsx`, barcha `pages/*` — `bg-white`→`bg-panel`, `border-slate-200`→`border-line`, `text-slate-500`→`text-muted`, `text-slate-400`→`text-faint`, `bg-slate-50/100`→`bg-panel-2`.
- [muhim] Menyu — tartib va nomlar TZ'ga zid: hozir Dashboard, Lidlar, Vazifalar, Kalendar, Uylar, Shartnomalar, To'lovlar, Sozlamalar; TZ: Ish stoli, Lidlar, Uchrashuvlar, Vazifalar, Mijozlar, Shaxmatka, Hisobotlar, Chat, Sozlamalar — `components/Layout.tsx` `NAV` — nomlarni "Ish stoli", "Uchrashuvlar", "Shaxmatka" ga, Uchrashuvlarni Vazifalardan oldinga; Mijozlar/Hisobotlar/Chat sahifasi yo'q (bo'lim tayyor bo'lmaguncha yashirin qolsin, backend kerak bo'lsa `BACKEND_TODO.md`); Shartnomalar/To'lovlar Shaxmatkadan keyin.
- [muhim] Menyu — yangi narsalar soni menyuda qizil belgida yo'q (faqat qo'ng'iroqchada) — `Layout.tsx` — `NavItem` ga `badge` (Lidlar: yangi lidlar, Vazifalar: muddati o'tgan, `useTaskCounts`), `bg-danger text-white text-xs rounded-full min-w-5`.
- [muhim] Lid kartochkasi — TZ 12 joylashuvi yo'q: o'ng ustun tor tugmalar ustuni emas, keng ma'lumot kartalari (QuickInfo, Meetings, Purchase, Deals, Calls); maydonlar chapda emas o'ngda; TZ ranglari (`#04222F` sarlavha, `#173042` maydonlar, `#0F2130` lenta) ishlatilmagan — `pages/LeadPage.tsx`, `pages/lead/QuickInfo.tsx` — `grid-cols-[320px_1fr_72px]`: chap = ContactBlock + QuickInfo maydonlari + teglar + fayllar; o'rta = lenta + yozish maydoni; o'ng = 72px ikonka-tugmalar (Qisqa ma'lumot, Skript, Uchrashuv, Kvartira, To'lov) → 360px yon panel; ranglar `bg-card-head/field/feed`.
- [muhim] Lid kartochkasi — takror raqam qizil ogohlantirishi frontendda yo'q (API maydoni `schema.d.ts:1260` da bor) — `pages/lead/ContactBlock.tsx` — chap ustun tepasida `bg-danger/15 text-danger-text` blok: mijoz nomi, etap, havola.
- [muhim] Lid kartochkasi — vazifa yo'q bo'lsa sariq eslatma yo'q; vazifa "doirasi" yo'q, "Bajarildi" tugmasi + natija maydoni (2 dan ortiq bosish) — `pages/lead/QuickInfo.tsx`, `components/TaskItem.tsx` — yozish maydoni ustida `bg-warning/15` eslatma (bosilsa Vazifa tabi ochiladi); chapda 24px doira, bosilsa bajarildi + `line-through text-muted`, natija ixtiyoriy ochiladi.
- [muhim] Lid kartochkasi — teglar chiplari "+ teg" (Enter qo'shadi, × o'chiradi) bilan tahrirlanmaydi, faqat ko'rsatiladi — `pages/lead/QuickInfo.tsx:119` — chap ustunda Chip + inline input.
- [muhim] Vazifalar — TZ uch ustun (muddati o'tgan qizil / bugun yashil / keyingi kulrang), hozir 5 tab va bitta ro'yxat — `pages/TasksPage.tsx` — ≥1024px da 3 ustun yonma-yon, ustun tepasida `danger/success/neutral` chiziq + son; Ertaga+Keyinroq → "Keyingi"; Bajarilgan — filtr; telefonda 3 tab.
- [muhim] Filtr — TZ keng panel (chap tayyor filtrlar / o'rta maydonlar / o'ng teglar va soni) emas, oddiy chip+select bloki; teglar filtri yo'q — `pages/leads/FiltersPanel.tsx` — DESIGN.md §7 "Filtr paneli" bo'yicha 3 ustunli panel, teglar soni uchun API kerak bo'lsa `BACKEND_TODO.md`.
- [muhim] Kanban — kartada teglar va vazifa holati rangi yo'q (faqat vaqt qizil/kulrang, vazifasiz — qizil ikonka; TZ: vazifa yo'q = sariq) — `pages/leads/LeadMiniCard.tsx` — chap 3px chiziq: `danger`/`success`/`neutral`/`warning`; 3 tagacha teg chip + "+N".
- [muhim] Shrift — Inter faqat `font-family` da nomlangan, yuklanmaydi (index.html da link yo'q, `@fontsource` yo'q) → tizim shrifti chiqadi — `index.html`, `src/index.css` — `@fontsource-variable/inter` o'rnatib `main.tsx` da import, `font-display: swap`.
- [o'rta] Top bar — umumiy top bar yo'q; Lidlar sahifasida jami son va summa ko'rsatilmaydi, tugma "Yangi lid" (TZ: "+ Qo'shish") — `pages/LeadsPage.tsx` — sarlavha qatoriga `summary` dan jami son/summa (`text-muted tabular-nums`), tugma matni "Qo'shish".
- [o'rta] Kanban — ustun summasi 0 bo'lsa bo'sh joy (brauzerda hamma ustunda summa yo'q) — `pages/leads/Kanban.tsx:48` — 0 bo'lsa ham "0 $" ko'rsatish.
- [o'rta] Sarlavhalar — `text-xl` (20px), TZ 18px — `components/ui.tsx` `PageHeader`, `LeadsPage.tsx` — `text-lg font-semibold`.
- [o'rta] Burchak — `rounded-xl`/`rounded-2xl` (card, Modal, Feed pinned), TZ 8px — `src/index.css` `card`, `ui.tsx` Modal, `lead/Feed.tsx` — hammasi `rounded-lg`.
- [o'rta] Oraliq — 8px ga karrali emas: `gap-1.5`, `px-2.5`, `py-1.5`, `space-y-0.5`, `p-0.5` keng ishlatilgan — `index.css` `btn`, Layout, Kanban — `gap-2`, `px-3`/`px-4`, `py-2`.
- [o'rta] Dashboard — plitkalarni joyini almashtirish va yashirish yo'q — `pages/DashboardPage.tsx` — plitka sarlavhasida "…" menyu (yashirish) + dnd-kit sortable, holat `localStorage`.
- [o'rta] Uchrashuvlar — soatlik kalendar va sudrab ko'chirish yo'q: hafta = kun kartalari ro'yxati, kun = slotlar ro'yxati — `pages/CalendarPage.tsx` — kun ko'rinishida soat o'qi (1 soat = 64px) + menejer ustunlari, MeetingChip ni dnd-kit bilan boshqa slotga; band slotga tashlash rad.
- [o'rta] Shaxmatka — kvartira bosilganda yon panel o'rniga `ApartmentCard` (oyna) ochiladi deb taxmin; planirovka rasmi + narx yon panelda bo'lishi kerak — `pages/RealtyPage.tsx`, `pages/realty/ApartmentCard.tsx` — o'ngdan 400px panel (telefonda pastdan varaq).
- [o'rta] Telefon — lid kartasida pastki menyu yashirinmaydi (TZ: to'liq ekran) — `components/Layout.tsx` — `fullScreen` bo'lsa pastki `nav` ham `hidden`, `main` `pb-0`.
- [kichik] Telefon — pastki menyuda 6 band, "Shartnomalar" sig'maydi; Sozlamalar/To'lovlar umuman kirib bo'lmaydi — `Layout.tsx` — 4 band + "Yana" (qolganlari pastdan ro'yxat).
- [kichik] Matnlar — kodga qattiq yozilgan (TZ: bitta joyda tursin) — barcha `.tsx` — `src/i18n/uz.ts` lug'at + `t()`; birinchi navbatda menyu, tugmalar, bo'sh holatlar.

### Accessibility

- [muhim] Shaxmatka — oq matn `bg-green-500` ustida 2.3:1, `bg-red-500` ustida 3.8:1 — `lib/realty.ts` `UNIT_STATUS` — bo'sh: `bg-success text-[#111C28]`, sotilgan: `bg-danger text-white font-semibold`, katakka `aria-label` "№1091, 1 xona, 42.5 m², sotilgan".
- [muhim] Lid kartochkasi — joriy etap tugmasi etap rangi (masalan ko'k) ustida `text-slate-900` — kontrast yetmaydi; boshqa etaplar ham `title` bilan — `pages/LeadPage.tsx:117` — joriy etap `bg-stage text-[#111C28]` + pastda 3px `accent`; `aria-current="step"`.
- [muhim] Fokus — `input` dan tashqari hech bir tugma/havolada `focus-visible` halqa yo'q — `src/index.css` `btn` — `focus-visible:ring-2 focus-visible:ring-primary-text focus-visible:ring-offset-2`.
- [muhim] Kichik kulrang matn — `text-slate-400` (#94a3b8, oq fonda 2.6:1) 49 joyda, shu jumladan vaqt, bo'sh holat, yorliqlar — `ui.tsx` Empty, `Feed.tsx`, `DashboardPage.tsx`, `CalendarPage.tsx` — `text-muted` (to'qda `#9FB0C2`, ochda `#5B6B7C`).
- [muhim] Telefon teginish — etap tugmalari ~24px, ikonka tugmalar `p-1.5` (~30px), "Bajarildi" `py-1`, chiplar `py-1` — `LeadPage.tsx`, `ui.tsx` Modal yopish, `FiltersPanel.tsx` Chip, `TaskItem.tsx` — telefonda `min-h-11 min-w-11`.
- [o'rta] Ikonka-tugmalar `aria-label` siz, faqat `title`: lid sarlavhasidagi Vazifa/Izoh (telefonda matn yashirin), Kanban/Ro'yxat, Filtr, "Yangi lid" (telefonda faqat ikonka), "Tiklash", "Tokenni yangilash" — `LeadPage.tsx:93,96`, `LeadsPage.tsx`, `settings/SimpleListTab.tsx:64`, `settings/IntegrationsTab.tsx:62` — `aria-label` qo'shish; Kanban/Ro'yxat uchun `aria-pressed`.
- [o'rta] Modal — fokus ichida qamalmaydi, ochilganda/yopilganda fokus boshqarilmaydi, `aria-labelledby` o'rniga `aria-label` — `components/ui.tsx` Modal — focus trap, birinchi maydonga fokus, yopilganda tetikka qaytarish.
- [o'rta] Kanban — kartani klaviatura bilan ko'chirib bo'lmaydi (`KeyboardSensor` yo'q) — `pages/leads/Kanban.tsx` — `useSensor(KeyboardSensor)` + kartada "Etap" menyusi.
- [o'rta] Pastki menyu yorlig'i `text-[10px]`, kartada `text-[11px]` — `Layout.tsx`, `LeadMiniCard.tsx`, `CalendarPage.tsx` — kamida `text-xs` (12px).
- [o'rta] Telefonda kiritish maydoni 14px → iOS zoom qiladi — `src/index.css` `input` — `text-base md:text-sm`.
- [kichik] `prefers-reduced-motion` hisobga olinmaydi (`animate-spin`, `scrollIntoView smooth`, sudrash `rotate-1`) — `ui.tsx`, `LeadPage.tsx:52`, `LeadMiniCard.tsx` — `motion-reduce:` variantlari, smooth faqat ruxsat bo'lsa.
- [kichik] Rang yolg'iz ma'no beradi: muddati o'tgan vazifa faqat qizil vaqt — `TaskItem.tsx`, `LeadMiniCard.tsx` — "muddati o'tgan" matni yoki `AlertCircle` + `sr-only`.

### Qolganlari

- [o'rta] Tasdiq — `window.confirm` (8 joy) dizayndan tashqari, telefonda xunuk — `ContractDetail.tsx:119,128`, `settings/*`, `PlansDialog.tsx:105` — umumiy `ConfirmDialog` (Modal asosida, xavfli tugma `bg-danger`).
- [o'rta] Yuklanish — har sahifa birinchi ochilishda butun ekranli spinner (brauzerda Lidlar, Lid, Uylar — 1–2 s bo'sh ekran) — `ui.tsx` PageLoader — sahifa shakliga mos skeleton (kanban ustunlari, kartochka bloklari).
- [o'rta] Bo'sh holatlar nima qilishni aytmaydi ("Vazifa yo'q", "Lidlar topilmadi", "Hali hech narsa yo'q") — `ui.tsx` Empty va chaqiruvlar — `Empty` ga `action` (matn + tugma): "Filtrlarni tozalang", "Birinchi izohni yozing".
- [o'rta] Xato bloki "Qayta urinish" tugmasisiz; kartochkada avtomatik saqlash holati ("Saqlandi") ko'rinmaydi — `ui.tsx` ErrorBox, `QuickInfo.tsx`, `ContactBlock.tsx` — `onRetry` prop; tahrirdan keyin 2s "Saqlandi ✓".
- [kichik] Kanban toast `bg-slate-900` qattiq yozilgan, `role` yo'q — `Kanban.tsx:146` — umumiy Toast komponenti, `role="alert"`.
- [kichik] Logotip — "U" harfi ko'k kvadratda, vaqtinchalik — `Layout.tsx` — dizayner tasdiqlagan SVG logotip (`public/`).
