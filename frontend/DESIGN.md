# Uy CRM — dizayn tizimi

Manba: TZ 11–13-bo'limlar (ustun), keyin `ui-ux-pro-max` qoidalari. TZ bilan ziddiyat bo'lsa TZ yutadi.
Uslub: to'q ko'k-kulrang ish muhiti (sukut bo'yicha), och rejim ixtiyoriy. Bezak yo'q: soya minimal, gradient yo'q.
Logotip, rang va ikonkalar o'zimizniki — boshqa CRM'dan hech narsa ko'chirilmaydi.

## 1. Rang tokenlari

Kodda faqat token nomi ishlatiladi (`bg-panel`, `text-muted`), xom hex yoki `slate-*` emas.

| Token | To'q (asosiy) | Och | Qayerda |
|---|---|---|---|
| `bg` | `#111C28` (TZ) | `#F4F6F9` | sahifa foni |
| `panel` | `#1A2836` (TZ) | `#FFFFFF` | menyu, karta, oyna |
| `panel-2` | `#22344A` | `#EEF2F6` | hover foni, kiritish maydoni foni |
| `line` | `#2A3D52` | `#DDE3EA` | chegara, ajratuvchi |
| `text` | `#E8EEF4` (TZ) | `#0F1A24` | asosiy matn |
| `muted` | `#9FB0C2` | `#5B6B7C` | ikkinchi darajali matn (≥4.5:1) |
| `faint` | `#8C9DB0` | `#5F6E7E` | placeholder, yordamchi matn (≥4.5:1 `panel` va `panel-2` ustida; 08.12.2026 tuzatildi: eski `#7A8B9C`/`#6B7A8A` 3.6–4.3:1 edi). Lid kartochkasida (`.lead-scope`, maydon foni `#1F3D53`) `#9FB0C2` |
| `primary` | `#2671D9` (TZ `#2F80ED` dan to'qroq, 08.12.2026 qaror) | `#2671D9` | asosiy tugma, faol menyu |
| `primary-hover` | `#1D5FBF` | `#1D5FBF` | hover/pressed (buyurtmachi tasdiqlagan) |
| `primary-text` | `#5B9BF5` | `#1E6FD9` | fondagi havola va faol ikonka matni |
| `success` | `#27AE60` (TZ) | `#27AE60` (fon) | yaxshi, bo'sh kvartira, bugungi vazifa (fon/chiziq/nuqta) |
| `success-text` | `#4CC27F` | `#1B7A43` | yashil **matn** (ochda `#1F8A4C` oqda 4.38:1 — yetmaydi) |
| `warning` | `#F2B233` (TZ) | `#8A6100` (matn) / `#F2B233` (fon) | ogohlantirish, bron, "vazifa yo'q" |
| `danger` | `#E5484D` (TZ) | `#C9353A` | xato, muddati o'tgan: chiziq, nuqta, chegara, `bg-danger/15` |
| `danger-solid` | `#D93A40` | `#C9353A` | **ustida oq matn bo'lgan** qizil fon: menyu hisoblagichi, sotilgan katak, xavfli tugma (oq 4.5:1+). `#E5484D` + oq = 3.9:1, 12–14px semibold ham "katta matn" emas |
| `danger-text` | `#FF6B6F` | `#C9353A` | to'q fonda qizil **matn** (`#E5484D` matnda 3.8:1 — yetmaydi) |
| `neutral` | `#5B6B7C` | `#A9B4C0` | sotuvda emas, keyingi vazifa; ustidagi matn **`text-text`** (to'q 4.7:1, och 8.4:1), oq emas (ochda 2.1:1) |

Lid kartochkasi (TZ 12, ikkala rejimda ham to'q qoladi — bu kartochkaning o'z uslubi):

| Token | Qiymat | Qayerda |
|---|---|---|
| `card-head` | `#04222F` | kartochka sarlavhasi |
| `card-field` | `#173042` | chap ustun maydonlari foni |
| `card-feed` | `#0F2130` | tarix lentasi foni |
| `accent` | `#4C8BF7` | faol chiziq (joriy etap, faol tab tagi) |
| `stage` | `#FFC861` | etap belgisi; ustidagi matn `#111C28` (11.2:1) |

Holat juftliklari (fon / ustidagi matn): `primary`/oq (4.7:1; hover `#1D5FBF` — 6.1:1). TZ'dagi `#2F80ED` oq matn bilan 3.87:1 bergani uchun buyurtmachi qarori bilan `#2671D9` olindi,
`success` fon ustida matn `#111C28` (6:1), oq emas (2.9:1); qizil fon + oq matn faqat `danger-solid` bilan; `neutral` fon + `text-text`; `stage` fon + `on-stage` (`#111C28`), hech qachon `text-text` (to'qda 1.3:1);
`warning` fon + `#111C28`. Yumshoq fon: `color-mix(in oklab, <token> 16%, transparent)` → Tailwind `bg-danger/15`.

## 2. Shrift

- Oila: **Inter** (o'z serverimizdan, `@fontsource-variable/inter` yoki `public/fonts`, `font-display: swap`), zaxira PT Sans, keyin `system-ui`.
- Raqamlar: jadval, summa, dashboard — `tabular-nums`.

| Token | O'lcham / qator | Og'irlik | Qayerda |
|---|---|---|---|
| `text-xs` | 12 / 16 | 400–500 | yorliq, vaqt, badge (minimal; 10–11px taqiqlanadi) |
| `text-sm` | 14 / 20 | 400 | **asosiy matn** (TZ) |
| `text-base` | 16 / 24 | 400 | telefonda kiritish maydoni (iOS zoom bo'lmasin) |
| `text-lg` | 18 / 26 | 600 | **sahifa/bo'lim sarlavhasi** (TZ) |
| `text-kpi` | 32 / 36 | 600 | **dashboard raqami** (TZ) |

`text-xl`/`text-2xl` sarlavhada ishlatilmaydi — sarlavha 18px.

## 3. Oraliq, burchak, soya

- Oraliq 8px karrali: `2`(8) `4`(16) `6`(24) `8`(32). `1`(4px) faqat ikonka-matn orasida ruxsat. `1.5`, `2.5`, `0.5` ishlatilmaydi.
- Burchak: hamma narsa `rounded-lg` = **8px** (TZ). Istisno: avatar/hisoblagich `rounded-full`. `rounded-xl/2xl` yo'q.
- Soya: to'q rejimda yo'q (chegara `line` yetadi); faqat sudralayotgan karta va ochiladigan oyna `shadow-lg`.
- Balandliklar: tugma/maydon 40px (`h-10`), telefonda 44px (`h-11`); top bar 56px; mobil pastki menyu 56px + safe-area.

## 4. Tailwind v4 ga tushirish (`src/index.css`)

```css
@import "tailwindcss";
@custom-variant light (&:where([data-theme="light"], [data-theme="light"] *));

:root {               /* to'q — sukut */
  color-scheme: dark;
  --bg:#111C28; --panel:#1A2836; --panel-2:#22344A; --line:#2A3D52;
  --text:#E8EEF4; --muted:#9FB0C2; --faint:#8C9DB0;
  --primary:#2671D9; --primary-hover:#1D5FBF; --primary-text:#5B9BF5;
  --success:#27AE60; --success-text:#4CC27F; --warning:#F2B233; --warning-text:#F2B233;
  --danger:#E5484D; --danger-solid:#D93A40; --danger-text:#FF6B6F; --neutral:#5B6B7C;
}
[data-theme="light"] {
  color-scheme: light;
  --bg:#F4F6F9; --panel:#FFFFFF; --panel-2:#EEF2F6; --line:#DDE3EA;
  --text:#0F1A24; --muted:#5B6B7C; --faint:#5F6E7E; --primary-text:#1E6FD9;
  --success-text:#1B7A43; --warning-text:#8A6100;
  --danger:#C9353A; --danger-solid:#C9353A; --danger-text:#C9353A; --neutral:#A9B4C0;
}
@theme inline {
  --color-bg:var(--bg); --color-panel:var(--panel); --color-panel-2:var(--panel-2); --color-line:var(--line);
  --color-text:var(--text); --color-muted:var(--muted); --color-faint:var(--faint);
  --color-primary:var(--primary); --color-primary-hover:var(--primary-hover); --color-primary-text:var(--primary-text);
  --color-success:var(--success); --color-warning:var(--warning); --color-danger:var(--danger);
  --color-danger-text:var(--danger-text); --color-danger-solid:var(--danger-solid); --color-neutral:var(--neutral);
  --color-success-text:var(--success-text); --color-warning-text:var(--warning-text); --color-on-stage:#111C28;
  --color-card-head:#04222F; --color-card-field:#173042; --color-card-feed:#0F2130;
  --color-accent:#4C8BF7; --color-stage:#FFC861;
  --font-sans:"Inter","PT Sans",ui-sans-serif,system-ui,sans-serif;
  --text-kpi:2rem; --text-kpi--line-height:2.25rem;
  --radius-lg:8px;
}
body { @apply bg-bg text-text text-sm antialiased; }
```

Rejim `<html data-theme>` da, `localStorage` ga yoziladi; birinchi kirishda — to'q. Almashtirgich: foydalanuvchi menyusida (Sun/Moon ikonka).
`@utility btn-*`, `input`, `card`, `label` lar faqat shu tokenlardan quriladi.

## 5. Komponent holatlari

| Komponent | default | hover | pressed | focus | disabled | error | loading |
|---|---|---|---|---|---|---|---|
| Tugma primary | `bg-primary text-white font-semibold` | `bg-primary-hover` | `bg-primary-hover scale-[.98]` | `ring-2 ring-primary-text ring-offset-2 ring-offset-bg` | `opacity-50 cursor-not-allowed` | — | spinner + matn ("Saqlanmoqda…"), `disabled`, kenglik o'zgarmaydi |
| Tugma outline | `border-line bg-panel text-text` | `bg-panel-2` | `bg-panel-2 border-muted` | yuqoridagi ring | shu | — | shu |
| Tugma ghost/ikonka | `text-muted`, min 40×40 (tel 44×44), `aria-label` majburiy | `bg-panel-2 text-text` | shu | shu | shu | — | shu |
| Xavfli tugma | `bg-danger-solid text-white` | `brightness-110` | — | shu | shu | — | shu |
| Maydon | `bg-panel-2 border-line h-10` | `border-muted` | — | `border-primary ring-2 ring-primary/30` | `opacity-60` | `border-danger` + ostida `text-danger-text text-xs` xabar, `aria-invalid`, `aria-describedby` | o'ng ichida spinner |
| Joyida tahrirlash | matn + hover'da qalamcha | `bg-panel-2` | → maydon | Enter saqlaydi, Esc bekor | — | maydon ostida xato | "Saqlandi ✓" 2s |
| Karta | `bg-panel border-line rounded-lg` | `border-primary/50` | — | ring | — | — | skeleton (`bg-panel-2 animate-pulse`) |
| Chip/teg | `bg-panel-2 text-text rounded-full h-7 px-3` | `bg-line` | faol: `bg-primary/15 text-primary-text border-primary` | ring | — | — | — |
| Oyna (Modal) | `bg-panel`, fon `bg-black/60` | — | — | ochilganda birinchi maydonga, Tab ichida aylanadi, yopilganda qaytadi | — | yuqorida xato bloki | — |

- **Bo'sh holat**: ikonka (24px, `text-faint`) + 1 qator nima bo'lgani + **nima qilish kerak** + tugma. Masalan: "Bugun vazifa yo'q. Lidlarga o'ting" [Lidlar].
- **Xato bloki**: `bg-danger/15 border-danger/40 text-danger-text`, ichida "Qayta urinish" tugmasi.
- **Toast**: pastda o'rtada, `bg-panel border-line`, `role="status"`, 5s; xato bo'lsa `role="alert"`.
- **Tasdiq**: o'chirish/bekor qilish — `ConfirmDialog` (Modal), `window.confirm` emas. Matn: nima o'chadi + qaytarib bo'ladimi.
- **Yuklanish**: sahifa birinchi ochilganda skeleton (ustun/karta shaklida), butun ekranli spinner emas. 300ms dan qisqa bo'lsa ko'rsatilmaydi.

## 6. Ekran skeleti

- **Chap menyu (≥768px)**: kengligi 224px (`w-56`), `bg-panel border-r border-line`. Tartib (TZ, o'zgarmas):
  Ish stoli · Lidlar · Uchrashuvlar · Vazifalar · Mijozlar · Shaxmatka · Hisobotlar · Chat · Sozlamalar.
  Qo'shimcha bo'limlar (Shartnomalar, To'lovlar) — Shaxmatka va Hisobotlar orasida yoki Hisobotlar ichida; TZ tartibini buzmaydi.
  Har band: Lucide ikonka 20px + nom; faol: `bg-primary/15 text-primary-text` + chapda 3px `accent` chiziq; yangi son — `bg-danger-solid text-white text-xs rounded-full min-w-5` o'ngda.
  Rolga ruxsat yo'q band umuman ko'rsatilmaydi. 1024px dan tor ekranda menyu 64px ikonka rejimiga yig'iladi (tooltip bilan).
- **Top bar (56px)**: chapda bo'lim/voronka nomi (18px) · kanban/ro'yxat almashtirgich · qidiruv (min 240px) · filtr tugmasi (faol son bilan) · jami son va summa (`text-muted tabular-nums`) · o'ngda `+ Qo'shish` (primary). Qo'ng'iroqcha va profil — eng o'ngda.
- **Telefon (<768px)**: pastki menyu 56px + `env(safe-area-inset-bottom)`, ko'pi bilan 5 band (Ish stoli, Lidlar, Vazifalar, Uchrashuvlar, "Yana" → qolganlari pastdan ochiladigan ro'yxatda). Yorliq 12px, teginish maydoni ≥44px. Yangi son belgisi ikonkada.
  Top bar 48px: sarlavha + qidiruv ikonkasi + `+`.

## 7. Ekranlar bo'yicha qoidalar

**Kanban.** Ustun 280px, `bg-bg`. Sarlavha: tepada 4px etap rangi chizig'i, nom (14px 600), son (`stage` badge), summa (`text-muted text-xs`, har doim ko'rinadi, 0 bo'lsa "0"). Karta: ism (600), summa, teglar (ko'pi bilan 3 chip + "+N"), vazifa holati — chap chetda 3px rang chizig'i: qizil=muddati o'tgan, yashil=bugun, kulrang=keyingi, sariq=vazifa yo'q. Sudrashda karta `shadow-lg rotate-1`, nishon ustun `ring-2 ring-primary`. Majburiy maydonli etapga tashlansa — kichik oyna, to'ldirilmaguncha "O'tkazish" o'chiq, bekor qilinsa karta joyiga qaytadi. Telefonda ustunlar yonga suriladi (`snap-x snap-mandatory`, ustun 85vw), sudrash o'rniga kartadagi "Etap" menyusi ham bor.

**Lid kartochkasi (TZ 12).** Chap menyu joyida qoladi, kartochka qolgan butun ekranni egallaydi, fon `card-feed`.
- Sarlavha `card-head`: orqaga (ro'yxatga), bitim raqami, ism; ostida etap chizig'i — voronka nomi, etaplar, joriy etap `stage` fonda, faol chiziq `accent`, "N kun".
- 3 ustun (`grid-cols-[320px_1fr_72px]`): **chap** — mas'ul, teglar (`+ teg`, Enter qo'shadi, × o'chiradi), maydonlar `card-field` fonda, bosib joyida tahrirlash, ofis bloki (operatorga ko'rinmaydi), fayllar, statistika; **o'rta** — tarix lentasi (sana bo'yicha guruh), pastda yopishgan Izoh | Vazifa | Xabar yozish maydoni; vazifa yo'q bo'lsa sariq eslatma (bosilsa vazifa yozish ochiladi); **o'ng** — tor tugmalar ustuni (ikonka + kichik yorliq, 72px): Qisqa ma'lumot, Skript, Uchrashuv, Kvartira, To'lov — bosilganda o'ngdan 360px panel ochiladi.
- Takror raqam: chap ustun tepasida `bg-danger/15 text-danger-text` blok — qaysi mijoz, qaysi etap, havola.
- Vazifa doirasi (24px, teginish 44px) bosilsa — bajarildi, matn `line-through text-muted`; muddati o'tgani `danger-text`.
- Telefonda: to'liq ekran (pastki menyu yashiriladi), qismlar ustma-ust: sarlavha → etap → yozish maydoni → lenta → maydonlar; o'ng ustun pastki gorizontal tugmalar qatoriga aylanadi.

**Filtr paneli.** Filtr tugmasi bosilganda top bar ostida keng panel (to'liq kenglik, max 480px balandlik, ichida scroll), 3 ustun: chap 220px — tayyor filtrlar (Mening lidlarim, Vazifasiz, Muddati o'tgan, Bugun yaratilgan…, saqlanganlar); o'rta — maydonlar 2–3 ustunli grid; o'ng 240px — teglar ro'yxati, har birida son (`text-muted tabular-nums`). Pastda "Tozalash" (ghost) va "Qo'llash" (primary). Telefonda — pastdan to'liq ekranli varaq, ustunlar ustma-ust.

**Vazifalar.** Uch ustun yonma-yon (≥1024px): Muddati o'tgan (ustun chizig'i `danger`), Bugun (`success`), Keyingi (`neutral`); sarlavhada son. Bajarilganlar — alohida filtr. Har vazifada doira-checkbox (bir bosish → natija maydoni), lid nomi havola, vaqt. Telefonda 3 tab (rangli nuqta + son).

**Ish stoli (dashboard).** Yuqorida: davr (Bugun/Kecha/Hafta/Oy/Davr) segmenti + xodim tanlash. Plitka: `card p-4`, yorliq 14px `muted`, raqam `text-kpi tabular-nums`, ostida izoh 12px; butun plitka bosiladigan havola (lidlar ro'yxati filtr bilan), hover `border-primary/50`. Grid 4 ustun (≥1280), 2 (telefon). Plitkalarni sudrab tartiblash va yashirish (holati `localStorage`/profilda). Diagrammalar: ustunli — `primary`, reja bajarilishi — `success`, ox va yorliq `muted`; diagramma rangi ma'noni yolg'iz tashimaydi (raqam yonida).

**Uchrashuvlar (kalendar).** Kun ko'rinishi: chapda soat o'qi (08:00–20:00, 1 soat = 64px), har ofis menejeriga ustun (min 200px). Uchrashuv kartasi `bg-primary/20 border-l-4 border-primary`, sudrab boshqa soat/ustunga; band soat ustida nishon `bg-danger/15` va tashlash rad etiladi. Bo'sh soat bosilsa — yangi uchrashuv. Hafta ko'rinishi — 7 ustun. Telefonda bitta menejer, kun ro'yxati.

**Shaxmatka.** Satr = qavat (yuqoridan pastga kamayadi), katak 80×56 (kompakt 56×44), podyezd orasida 16px. Ranglar (TZ): bo'sh `success` (matn `#111C28`), bron `warning` (matn `#111C28`), sotilgan `danger-solid` (oq, 600), sotuvda emas `neutral` (matn `text-text`). Rang bilan birga holat `aria-label`da va afsonada. Bosilganda o'ngdan 400px yon panel: planirovka rasmi, narx, m², 12/24/36 oylik hisob, "Bron qilish". Filtrga mos kelmagan katak `opacity-30`. Telefonda grid yonga suriladi, panel pastdan varaq.

**Hisobotlar (ROP, 09.12.2026).** Ish stoli uslubining davomi — yangi komponent emas.
- Filtr qatori Ish stoli bilan bir xil: davr segmenti tugmalari `btn` (h-10), xodim/loyiha `select.input w-auto`, oxirida hisoblangan davr matni (`text-xs text-muted tabular-nums`, "01.12.2026 — 31.12.2026"). Davrga bog'liq bo'lmagan tab (Prognoz) — segment o'rniga `text-xs text-muted` "Hozirgi holat".
- Tablar Sozlamalar bilan bir xil ko'rinish (`border-b-2`, faol `border-primary text-primary-text`). `role="tab"` qo'yilsa — to'liq naqsh: `aria-controls` + `role="tabpanel" aria-labelledby`, roving `tabIndex` (faol 0, qolgan -1), ←/→/Home/End. Aks holda rol qo'yilmaydi, faolida `aria-current="page"`. Telefonda faol tab `scrollIntoView({inline:'nearest'})`.
- Ko'rsatkich plitkasi (`Stat`): `card p-4`, yorliq `text-sm text-muted`, bitta son — `text-kpi font-semibold tabular-nums` (Ish stoli `Tile` bilan bir xil); pul (1–2 valyuta, har biri alohida qatorda) — `text-lg font-semibold`. Izoh `text-xs text-muted`, `truncate` bo'lsa to'liq matn `title` da ham. Son lidlarga tegishli bo'lsa butun plitka `Link` (lidlar ro'yxati shu filtr bilan) — TZ "raqam bosilsa ro'yxat", 2 bosish.
- Jadval: `card` ichida, sarlavha qatori `bg-panel-2 text-xs font-medium text-muted`, `th` va birinchi ustun `whitespace-nowrap`; katak `px-4 py-2`; raqam/summa/sana — `text-right tabular-nums`; qiymat yo'q — "—" (0 emas, bo'sh emas); valyutalar qo'shilmaydi, har biri alohida qatorda; jami — `tfoot border-t border-line font-semibold`. Lidlar soni ko'rsatilgan katak — `Link text-primary-text hover:underline` (lidlar ro'yxatiga, filtr bilan). Matnli havolalar ham `text-primary-text` (rangsiz havola yo'q).
- Jadval kengligi konteynerdan oshsa: o'rovchi `overflow-x-auto` + `tabIndex={0} role="region" aria-label={sarlavha}` (klaviatura bilan suriladi, fokus halqasi ko'rinadi); birinchi ustun `sticky left-0 z-10 bg-panel` (sarlavhada `bg-panel-2`). Yon tomonda yashirin ustun borligini o'ng chetdagi soya ko'rsatadi (`shadow-[inset_-8px_0_8px_-8px_rgb(0_0_0/0.4)]`).
- Bo'lim sarlavhasi `h2 text-sm font-semibold` (sahifa `h1` dan keyin `h3` emas). Tushuntirish matni `text-xs text-muted max-w-prose`.
- Ulush ustunchalari (`CountBars`): Ish stoli `Bars` bilan bir xil — chiziq `h-2 rounded-full bg-primary` foni `bg-panel-2`, son va % matnda (rang yolg'iz ma'no bermaydi). Qator lidlarga olib borsa — `Link` (2 bosish).
- Holatlar: birinchi yuklanish — plitka va jadval shaklidagi skeleton (`PageLoader variant="cards"` yoki shu shakl), qator-skeleton emas. Filtr almashganda eski ma'lumot turadi (`keepPreviousData`), lekin kontent `aria-busy` + `opacity-60 transition-opacity` bo'ladi. Butun tab bo'sh bo'lsa (masalan, yo'qotish 0) — 5 ta bo'sh karta emas, bitta `Empty` (nima bo'lgani + "Davrni o'zgartiring" tugmasi). Bo'sh maydon kartalari bitta qatorga yig'iladi ("To'ldirilmagan: Yoshi, Maqsad…").
- Ogohlantirish **matni** har doim `text-warning-text` (`text-warning` ochda oqda 1.8:1). Sariq belgi faqat ma'noli joyda (namuna 0 bo'lsa raqam "—", sariq emas); izoh `title` emas — `Tooltip`/ko'rinadigan matn (teginish va klaviatura uchun).
- Eksport (Excel/PDF): `btn-outline`, kenglik o'zgarmaydi (`min-w-28`), jarayonda ikonka o'rniga `Spinner` + `aria-busy`, matn o'zgarmaydi; xato — `ErrorBox`; muvaffaqiyat — toast "Fayl yuklandi".

## 8. Accessibility

- Kontrast: matn ≥4.5:1, katta matn/ikonka ≥3:1 — yuqoridagi tokenlar tekshirilgan; yangi rang qo'shilsa tekshiriladi.
- Fokus: har interaktiv elementda `focus-visible:ring-2 ring-primary-text ring-offset-2 ring-offset-bg`; `outline-none` faqat ring bilan.
- Ikonka-tugmada `aria-label` (title yetmaydi). Bildirishnoma soni `aria-label`da.
- Teginish maydoni telefonda ≥44×44, elementlar orasi ≥8px.
- Rang yolg'iz ma'no bermaydi: muddati o'tgan = qizil + ikonka/matn; shaxmatka = rang + afsona + `aria-label`.
- Forma: har maydonda `<label for>`, xato `aria-describedby`, majburiy `*` + `aria-required`.
- Oyna: `role="dialog" aria-modal aria-labelledby`, fokus ichida qamaladi, Esc yopadi, fokus qaytadi.
- Klaviatura: kanbanda kartani klaviatura bilan ko'chirish (dnd-kit `KeyboardSensor`) yoki "Etap" menyusi.
- `prefers-reduced-motion`: animatsiyalar (`animate-pulse`, sudrash burilishi, smooth scroll) o'chadi — `motion-reduce:` variantlari.
- Telefonda kiritish maydoni 16px. Matn 12px dan kichik emas.
- Til: hamma matn bitta lug'atda (`src/i18n/uz.ts`), `<html lang>` til bilan almashadi.
