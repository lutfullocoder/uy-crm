# UI/UX audit — Uy CRM admin paneli

Sana: 2026-12-15. Muhit: lokal (`localhost:5173` + docker API, demo ma'lumot). Production'ga tegilmadi.
Brauzerda ko'rildi: ROP — hamma sahifa 1440px; asosiy sahifalar 390px; Ish stoli va lid kartasi och rejimda;
operator — Ish stoli (1440) va Vazifalar (390). Ofis menejeri brauzerda ochilmadi — u rol koddan tahlil qilindi.
Konsolda xato yo'q (ROP sessiyasi).

**Umumiy xulosa.** Ilova "noldan chizish"ni talab qilmaydi. Tizimli dizayn bor (tokenlar, shadcn/Radix, `DESIGN.md`,
filtrlar URL'da, `useConfirm`, skeleton, 44px qoidasi, `prefers-reduced-motion`). Muammolar boshqa joyda:
(1) bir xil narsa har sahifada boshqacha qilingan: segment, qidiruv, sahifalash, sana formati, checkbox;
(2) mobil lidlar ro'yxati — gorizontal scroll'li jadval;
(3) kundalik oqimlarda keraksiz qadamlar bor: global qidiruv yo'q, "bugungi ishim" ko'rinmaydi, saralash yo'q;
(4) formalarda xato maydon yonida chiqmaydi, maska yo'q, saqlanmagan o'zgarish haqida ogohlantirish yo'q.

---

## 1. Inventar

### 1.1 Route'lar va rollar

| Route | Sahifa | Operator | Ofis menejeri | ROP | Izoh |
|---|---|---|---|---|---|
| `/login` | Kirish | ✓ | ✓ | ✓ | |
| `/` | Ish stoli (dashboard) | ✓ | ✓ | ✓ | ROP: xodim tanlash, Rejalar, xodimlar jadvali |
| `/leads` | Lidlar: kanban / ro'yxat (`?view=list`) | ✓ o'zi | ✓ o'zi | ✓ hammasi | ROP: Eksport, Import |
| `/leads/:id` | Lid kartasi | ✓ | ✓ | ✓ | ROP: birlashtirish, o'chirish, yopilganni qayta ochish |
| `/tasks` | Vazifalar (3 ustun) | ✓ | ✓ | ✓ | ROP: "Barcha xodimlar" |
| `/calendar` | Uchrashuvlar | — | ✓ | ✓ | Kun/Hafta, Ish jadvali |
| `/calls` | Qo'ng'iroqlar jurnali | ✓ | ✓ | ✓ | ROP: xodim filtri |
| `/clients` | Mijozlar (kontaktlar) | ✓ | ✓ | ✓ | |
| `/realty` | Shaxmatka | ✓ | ✓ | ✓ | Excel import, kvartira paneli (bron/sotuv) |
| `/contracts` | Shartnomalar (`?open=id` — tafsilot) | — | ✓ | ✓ | |
| `/payments` | To'lovlar | — | ✓ | ✓ | ROP sukut: "Tasdiq kutmoqda" |
| `/reports` | Hisobotlar, 6 tab | — | — | ✓ | Excel/PDF, Reklama xarajati |
| `/chat` | Chat | ✓ | ✓ | ✓ | **API yo'q** — faqat bo'sh holat |
| `/settings` | Sozlamalar, 10 tab (`?tab=`) | — | — | ✓ | |

Ruxsatsiz route `/` ga qaytaradi (`RequireAuth roles`). Menyuda ruxsatsiz band ko'rinmaydi.

### 1.2 Oynalar (Dialog / Modal) — 30 ta

Lidlar: Yangi lid · Lidlarni Excel'dan yuklash · Etapga o'tkazish (majburiy maydonlar) · Boshqa lidni birlashtirish ·
Qo'ng'iroq tugadi · Uchrashuv belgilash / ko'chirish · Bron qilish / Sotuv · Bron / sotuvni bekor qilish.
Shartnoma: Shartnoma (yaratish) · Shartnoma №… (tafsilot) · Shartnomani bekor qilish · Grafikni qo'lda tuzish · To'lov · ….
Kalendar: Ish jadvali · Uchrashuv. Shaxmatka: Kvartira №… · Excel'dan yuklash. Ish stoli: Oylik reja.
Hisobotlar: Reklama xarajati. Sozlamalar: etap, maydon, skript, xodim, forma, Meta sahifasi.
Mobil: "Bo'limlar" (Yana menyusi). Tasdiq oynasi (`useConfirm`) — 9 faylda.
Yon panellar (lid kartasi): Skript, Qo'ng'iroqlar, Uchrashuvlar, Kvartira, Shartnoma va to'lov.

### 1.3 Jadval va ro'yxatlar

| Joy | Ko'rinish | Qidiruv | Filtr | Saralash (UI) | API saralashni qo'llaydimi | Sahifalash |
|---|---|---|---|---|---|---|
| Lidlar ro'yxati | `<table>` min 760px | debounce 300ms | keng panel, URL'da | **yo'q** | ✓ `created_at, stage_changed_at, last_activity_at, amount` | ← 1/N → |
| Kanban | ustunlar | shu | shu | — | — | "Ko'proq" |
| Mijozlar | ro'yxat | Enter bilan | — | yo'q | tekshirilmagan | Oldingi/Keyingi |
| Qo'ng'iroqlar | ro'yxat | Enter bilan | tur, sana, xodim | yo'q | ✓ `started_at, duration, talk_seconds` | Oldingi/Keyingi |
| Shartnomalar | ro'yxat | blur/Enter | qarzdor, holat | yo'q | ✓ `contract_date, number, price` | Oldingi/Keyingi |
| To'lovlar | ro'yxat | yo'q | holat, sana | yo'q | ✓ `paid_at, amount, created_at` | Oldingi/Keyingi |
| Vazifalar | 3 ustun | yo'q | bajarilganlar, xodim | — | — | "Ko'proq" |
| Hisobot jadvallari | `<table>`, sticky 1-ustun | — | davr | yo'q | — | — |

### 1.4 Kim ishlatadi va eng ko'p vazifalar

Qadamlar koddan sanaldi (bosish soni, matn kiritish hisobga olinmaydi). Boshlanish nuqtasi — istalgan sahifa.

| # | Vazifa | Kim | Hozirgi yo'l | Qadam |
|---|---|---|---|---|
| 1 | Kiruvchi qo'ng'iroq yoki Telegram'dan kelgan raqam bo'yicha lidni topish | Operator, ofis | Lidlar → qidiruv maydoni → (yozish) → natija | 3 |
| 2 | Bugungi va muddati o'tgan vazifani bajarish | Operator | Vazifalar → (telefonda sukut "Bugun" — o'tganlar uchun tab) → doira → (natija) → ✓ | 3–4 |
| 3 | Lidga qo'ng'iroq va natija | Operator | Lid → Qo'ng'iroq → (2+ raqam bo'lsa tanlash) → natija oynasi → Saqlash | 3–4 |
| 4 | Etapni o'zgartirish | Operator, ofis | Kartada: etap → etap (2). Kanban: sudrash (1). Ro'yxatdan: lid → etap → etap (3) | 1–3 |
| 5 | Yangi lid kiritish | Operator | Lidlar → Qo'shish → (telefon, ism) → Saqlash. Kanban ustunida "+" ham bor | 3 |
| 6 | To'lovni tasdiqlash | ROP | To'lovlar (sukut "kutmoqda") → Tasdiqlash | 2 |
| 7 | Uchrashuvga "Keldi/Kelmadi" | Ofis | Uchrashuvlar → uchrashuv → holat | 3 |

---

## 2. Muammolar

Muhimlik: **P0** — ishni bajarishga to'sqinlik qiladi yoki xatoga olib keladi; **P1** — sekinlashtiradi yoki chalkashtiradi;
**P2** — sayqal.

### 2.1 Umumiy (layout, navigatsiya, izchillik)

| Sahifa | Muammo | Foydalanuvchiga ta'siri | Yechim | Muh. |
|---|---|---|---|---|
| Layout | Global qidiruv yo'q. Raqamni topish uchun avval Lidlar sahifasiga o'tish kerak | Qo'ng'iroq paytida 2–3 soniya va kontekst yo'qoladi | Top barda qidiruv (`/` yoki `Ctrl+K`), `/leads/?q=` va `/contacts/?search=` dan natija, Enter — lid kartasi | P0 |
| Layout | Desktop top bar (56px) bo'sh: faqat qo'ng'iroqcha va mavzu tugmasi. Sahifa sarlavhasi uning ostida alohida qator | Ekranning tepasi isrof, ayniqsa kanbanda | Top barga: qidiruv, "+ Lid" (asosiy tezkor amal), qo'ng'iroqcha, profil menyusi (mavzu, chiqish shu yerga) | P1 |
| Sidebar | 12 band tekis ro'yxat, guruh yo'q | Kerakli bo'limni ko'z bilan topish qiyin | TZ tartibini saqlab 4 guruh: Ish · Sotuv · Tahlil · Tizim (PLAN §1) | P1 |
| Sidebar | Yig'ilgan menyuda son belgisi `text-[10px]` | 12px qoidasi buziladi, o'qilmaydi | Ikonka burchagida nuqta + `aria-label`dagi son, yoki 12px belgi | P2 |
| Chat | Sahifa bor, API yo'q — faqat bo'sh holat | Menyudagi band hech narsa qilmaydi | **Sizning qaroringiz kerak:** menyudan vaqtincha yashirish (route qoladi) yoki "Tez kunda" belgisi bilan qoldirish | P1 |
| Hamma | Segment almashtirgich 4 xil: `Tabs` (Lidlar), `Button` guruhi (Ish stoli, Qo'ng'iroqlar), xom `<button>` (Shartnomalar, To'lovlar), `Button secondary` ro'yxati (Sozlamalar → Ro'yxatlar) | Har sahifada boshqa ko'rinish, klaviatura xatti-harakati turlicha | Bitta `SegmentedControl` (Radix ToggleGroup yoki Tabs asosida) | P1 |
| Shartnomalar | Faol "Qarzdorlar" segmenti qizil fonda | Qizil — xato/xavf ma'nosi, filtr holati uchun emas | Faol segment hamma joyda bir xil (accent) | P1 |
| Hamma | Qidiruv 3 xil ishlaydi: yozganda (Lidlar), Enter (Mijozlar, Qo'ng'iroqlar), blur (Shartnomalar). Ikonka joyi ham har xil | Foydalanuvchi natija kutadi, kelmaydi | Bitta `SearchInput`: debounce 300ms, URL'da, tozalash tugmasi | P1 |
| Hamma | Sahifalash 3 xil: "← 1/N →", "Oldingi 2 Keyingi", "Ko'proq ko'rsatish" | Izchil emas; jami son ba'zida yo'q | Bitta `Pagination` (jami, oraliq "1–50 / 214", oldingi/keyingi) | P2 |
| Hamma | Sana formati 4 xil: "8 dek, 15:56", "8 dek 2026", Ish stolida xom "2026-12-15", Hisobotlarda "01.12.2026 — 31.12.2026" | Tez solishtirish qiyin, ISO ko'rinishi texnik | Bitta qoida `lib/format.ts`: sana "15 dek 2026", qisqa "15 dek", davr "1–31 dek 2026" | P1 |
| Hamma | Native `<input type="checkbox">` 12 joyda, `Checkbox` komponenti bor | Fokus/rang izchil emas, mobil 44px'ga tushmaydi | `Checkbox` ga o'tkazish | P2 |
| Hamma | Xom `<button>` 48 ta (32 fayl), ko'plari o'z klassi bilan | Hover/fokus/disabled holatlari tarqoq | `Button`/`buttonVariants` ga o'tkazish (etap tanlagich kabi maxsuslari qoladi) | P2 |
| Hamma | Toast yo'q (faqat kanbanda mahalliy) | Saqlandi/yuborildi tasdig'i ko'rinmaydi | Global `toast()` (o'z komponentimiz, kutubxonasiz) | P1 |
| Hamma | Ro'yxat sahifalarida yuklanish — markazdagi `Spinner` (Mijozlar, Qo'ng'iroqlar, Shartnomalar, To'lovlar, Vazifalar) | Sahifa "sakraydi" | Qator shaklidagi skeleton | P2 |

### 2.2 Ish stoli

| Muammo | Ta'siri | Yechim | Muh. |
|---|---|---|---|
| 12 ta bir xil plitka + voronka + 3 diagramma; asosiy amal yo'q | Operator nimadan boshlashni bilmaydi | Tepada "Bugun" bloki: muddati o'tgan va bugungi vazifalar (mavjud `/tasks/?bucket=` API), bitta bosishda bajarish | P0 |
| Operatorga ham Tushum, Bronlar, Sotuvlar plitkalari chiqadi (har doim 0) | Shovqin | Rolga qarab plitka to'plami (ma'lumot o'zgarmaydi, faqat ko'rsatish) | P1 |
| Hamma plitka bir xil vaznda, raqamlar katta (32px), izoh kichik | Muhim signal (muddati o'tgan 6) boshqalar orasida yo'qoladi | Signal plitkalari alohida qatorda, qolganlari ixcham jadval-qator ko'rinishida | P1 |
| Davr segmenti "Davr" tanlanganda 2 ta native sana maydoni chiqadi | Qo'shimcha joy, locale format "dd/mm/yyyy" | Bitta "Davr" tugmasi → popover ichida ikki sana | P2 |
| Bo'sh diagramma: faqat "Ma'lumot yo'q" | Keyingi qadam yo'q | "Bu davrda lid yo'q. Davrni o'zgartiring" + tugma | P2 |

### 2.3 Lidlar (kanban va ro'yxat)

| Muammo | Ta'siri | Yechim | Muh. |
|---|---|---|---|
| **Mobil ro'yxat — 760px jadval, gorizontal scroll.** Holat, mas'ul, vazifa ustunlari ekrandan tashqarida | Telefonda ro'yxatdan foydalanib bo'lmaydi | <768px da qator → karta: ism, telefon, etap, keyingi vazifa (rang + matn), summa | P0 |
| Ro'yxatda saralash yo'q, API esa 4 maydonni qo'llaydi | "Eng uzoq ishlanmagan" lidni topish mumkin emas | Ustun sarlavhasini bosib saralash (`?ordering=`), faqat API qo'llaydigan ustunlarda | P1 |
| Jadval sarlavhasi sticky emas | 50 qatorda ustun nomi yo'qoladi | `sticky top-0` thead | P1 |
| Qatorda tezkor amal yo'q (qo'ng'iroq, etap, vazifa) | Har amal uchun kartani ochish kerak (+1–2 qadam) | Hover/fokusda o'ng chetda: Qo'ng'iroq, Etap ▾ | P1 |
| Mobil sarlavha 3 qator (sarlavha + almashtirgich + filtr; Eksport/Import/+ ikonkalar; qidiruv) ≈170px | Kontent uchun joy kam | 2 qator: sarlavha + "+" + "⋯" (Eksport/Import menyuda); qidiruv + filtr | P1 |
| Etap belgisi hamma joyda sariq (`#FFC861`) — faqat nuqta rangi farq qiladi | Sariq "status" emas, ko'z charchaydi; etaplar farqi sezilmaydi | **Qaror kerak (TZ):** neytral chip + etap rangi nuqtasi | P1 |
| "Vazifasiz" qizil ikonka bilan, "muddati o'tgan" ham qizil | Ikki xil holat bir rangda | "Vazifasiz" — sariq (ogohlantirish), "o'tgan" — qizil | P2 |
| Kanban karta ichida 4 qator matn, ism ostida telefon yoki "abc" kabi izoh | Ko'p shovqin | Karta zichligi: ism, summa, keyingi vazifa; qolgani hover'da | P2 |

### 2.4 Lid kartasi

| Muammo | Ta'siri | Yechim | Muh. |
|---|---|---|---|
| "Keyingi qadam" (eng yaqin ochiq vazifa) faqat lenta oxirida | Kartani ochganda nima qilish kerakligi darhol ko'rinmaydi | Sarlavhada etap ostida "Keyingi: Qo'ng'iroq · Bugun 15:00" chip, bosilsa bajarish | P1 |
| Maydonlar saqlanmagan holda boshqa sahifaga o'tsa ogohlantirish yo'q (pastki "Saqlash" paneli bor, lekin `useBlocker` yo'q) | Kiritilgan ma'lumot yo'qoladi | `useBlocker` + `beforeunload`, faqat o'zgarish bo'lsa | P1 |
| Och rejimda ham `card-head/feed` alohida tokenlar; to'q rejimda `.lead-scope` boshqa kulranglar (1–2% farq) | Ikki palitrani yuritish, Portal menyularga `className="lead-scope"` majburiy | `.lead-scope` ni olib tashlash, kartani umumiy tokenlarga o'tkazish (**qaror kerak**, 10.12 buyurtmachi qarori) | P1 |
| Tezkor panellar (Skript, Kvartira, To'lov) va "⋯" ichidagi Kontakt/Statistika — ikki joyda yashiringan | Kontakt raqamlarini topish qiyin | Kontakt (raqamlar) "Asosiy" tab tepasiga, Statistika — "⋯" da qoladi | P2 |
| Struktura yaxshi: etap 2 bosish, lenta, yozish paneli, mobil "Ma'lumotlar/Faoliyat" | — | Saqlanadi | — |

### 2.5 Boshqa sahifalar

| Sahifa | Muammo | Ta'siri | Yechim | Muh. |
|---|---|---|---|---|
| Vazifalar | Telefonda sukut tab — "Bugun", hatto u bo'sh va o'tganlarda 4 ta bo'lsa | Muddati o'tgan vazifa ko'rinmay qoladi | Sukut — birinchi bo'sh bo'lmagan ustun | P0 |
| Vazifalar | Bo'sh ustun: "Vazifa yo'q", keyingi qadam yo'q; desktopda 3 bo'sh baland ustun | Bo'sh joy | Bo'sh holat matni + "Lidlarga o'tish"; ustun balandligi kontentga qarab | P2 |
| Uchrashuvlar | Hafta ko'rinishi — 7 ta past karta, soat o'qi yo'q (DESIGN.md §7 da bor, kodda yo'q) | Bo'sh soatni ko'rish qiyin | Hafta — soat o'qi bilan grid (08–20) | P2 |
| Shartnomalar | Qator — ichida tugma va alohida `tel:` havola; summa, qoldiq, progress bir blokda | Zich, skanerlash qiyin | Jadval (desktop) / karta (mobil): raqam, mijoz, narx, qoldiq, holat, keyingi to'lov | P1 |
| To'lovlar | Bo'sh holatda keyingi qadam yo'q; sana maydonlari native (dd/mm/yyyy) | — | Bo'sh holat + sana popover | P2 |
| Mijozlar | Saralash yo'q; qator bosilsa eng so'nggi lid ochiladi (kutilmagan) | Mijoz ≠ lid, chalkashlik | Qatorda lidlar soni va "Lidni ochish"; mijoz sahifasi yo'qligi — API cheklovi emas, alohida qaror | P2 |
| Shaxmatka | Kuchli; filtr yorliqlari ("Xonalar", "Holat") va select'lar kichik, legend ostida | — | Filtr qatorini top bar uslubiga keltirish | P2 |
| Sozlamalar | 10 tab bitta qatorda, 1440 da sig'adi, telefonda scroll | Kerakli tabni topish | Chap vertikal navigatsiya (desktop), ro'yxat (mobil) | P2 |
| Sozlamalar | Etap/teg rang tanlagichida xom hex (`#4C8BF7`, `#ccc`) | Kod qoidasi buziladi (bu ma'lumot sukuti, UI rangi emas) | Sukut palitrasini `lib/` da konstanta sifatida saqlash | P2 |
| Login | Kichik karta, shrift va maydon to'g'ri; parolni ko'rsatish tugmasi yo'q, Caps Lock ogohlantirishi yo'q | Kirish xatolari | Ko'z tugmasi (`aria-label`), xato matni maydon ostida | P2 |

### 2.6 Formalar

| Muammo | Ta'siri | Yechim | Muh. |
|---|---|---|---|
| Server xatolari bitta matnga yig'iladi (`errorMessage`) va forma tepasida `ErrorBox` da chiqadi; `aria-invalid` faqat qo'shimcha maydonlarda | Qaysi maydon xato — topish kerak | `ApiError.data` dan maydon xatolarini ajratib, maydon ostida `aria-describedby` bilan | P1 |
| Telefon maydonida maska yo'q (`type="tel"`, placeholder bor) | Noto'g'ri format, takror tekshirish | `+998 __ ___ __ __` maskasi (o'z kodimiz, kutubxonasiz), qiymat API'ga avvalgidek | P1 |
| Summa maydonida guruhlash yo'q (`1500000`) | Nol xatosi (pul!) | Kiritishda "1 500 000" ko'rinish, API'ga toza raqam | P1 |
| Oynalarda saqlanmagan o'zgarish bo'lsa ham Esc/overlay bilan yopiladi | Ma'lumot yo'qoladi | O'zgarish bo'lsa yopishda tasdiq | P2 |
| Ko'p formalar bo'limsiz (bitta ustun) | Uzun formalar (Shartnoma, Xodim) og'ir | Mantiqiy bo'limlar, 2 ustun (desktop) | P2 |

### 2.7 Vizual tizim va accessibility

| Muammo | Ta'siri | Yechim | Muh. |
|---|---|---|---|
| Uch xil ko'k: `primary #2671D9`, `primary-text #5B9BF5`, `accent #4C8BF7` | Accent bitta emas | `accent` → `primary-text` ga birlashtirish | P2 |
| Avatar ranglari — 7 ta xom hex (`avatarColor`) | Bezak rangi, "bitta accent" qoidasiga zid | Neytral avatar (`panel-2` + `text`), yoki tokenlangan 1 rang | P2 |
| Spacing: 8px karrali qoida bor, lekin sahifalar `p-4 md:p-6`, kartalar `p-4`, ro'yxat `p-4` — zich ma'lumotda keng | Ekranga kam qator sig'adi | Zichlik tokeni: jadval qatori 40px, ro'yxat 48–56px | P2 |
| Kontrast: tokenlar WCAG AA tekshirilgan (DESIGN.md §1). Brauzerda yangi muammo ko'rilmadi | — | Yangi tokenlarni ham hisoblab tekshirish | — |
| Klaviatura: Radix komponentlari tayyor; kanbanda `KeyboardSensor` ulanmagan (faqat Pointer/Touch) | Klaviatura bilan etap o'zgartirish faqat kartadan | `KeyboardSensor` yoki kartada "Etap" menyusi | P2 |

---

## 3. Saqlanadigan kuchli tomonlar

Tokenlar va WCAG hisob-kitoblari, Radix asosidagi Dialog/AlertDialog/Dropdown, filtrlar URL'da, `useConfirm` (xavfli amal
nima o'chishini aytadi), lid kartasining amoCRM tuzilishi, etap shartlari oynasi, mobil 44px qoidasi, `prefers-reduced-motion`,
`skeleton-delay` (300ms), bo'sh holat komponenti.

## 4. Tekshirilmagan narsalar

- Ofis menejeri roli brauzerda ochilmadi (koddan tahlil qilindi).
- 768px kenglik, uzun ism, ko'p qator (demo bazada 4 lid), API xatosi holati — sinalmadi.
- Ekran o'quvchi (VoiceOver) bilan sinov qilinmadi.
- Mijozlar endpointida `ordering_fields` aniq e'lon qilinmagan — saralashni qo'shishdan oldin tekshiriladi.
