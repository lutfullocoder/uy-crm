# Uy CRM — dizayn tekshiruvi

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
