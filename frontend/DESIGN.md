# Uy CRM — dizayn tizimi

Manba (ustunlik tartibida): **buyurtmachi qarorlari** (sana bilan belgilangan) → TZ 11–13-bo'limlar → `ui-ux-pro-max` qoidalari.
**15.12.2026, buyurtmachi qarori (premium SaaS redizayn, commitlar `f127b59`, `c7bafa2`):** "kamroq ma'lumot, ko'proq aniqlik" — neytral palitra, yagona **indigo** accent, och va to'q rejim, yengil soya, ramkali ilova qobig'i. Bu 10.12.2026 qarori (zinc + ko'k `#2671D9`) va 15.12 redizayn rejasining Q3/Q4 bandlaridan ustun turadi; TZ 11'dagi fon/panel/matn qiymatlari (`#111C28`, `#1A2836`, `#E8EEF4`) va lid kartochkasining alohida ranglari (`#04222F`, `#173042`, `#0F2130`, `#4C8BF7`, `#FFC861`) ishlatilmaydi.
TZ'dan saqlanadi: to'q rejim sukut, och rejim bor; holat ranglari ma'nosi (yashil/sariq/qizil/kulrang — shaxmatka va vazifalar); Inter; Lucide; 8px burchak va 8px karrali oraliq; ekran skeleti va 2 bosish qoidasi.
Bezak yo'q: gradient yo'q, soya faqat §3 dagi joylarda. Yagona istisno — mavsumiy qor (§10). Logotip, rang va ikonkalar o'zimizniki — boshqa CRM'dan hech narsa ko'chirilmaydi.

## 1. Rang tokenlari (15.12.2026, buyurtmachi qarori)

Hamma qiymat `src/index.css` da. **Komponent va sahifada hex, `zinc-*`/`slate-*`/`indigo-*`, `bg-black`/`bg-white` yozilmaydi** — faqat token nomi (`bg-panel`, `text-muted`). Istisno: foydalanuvchi tanlagan ma'lumot rangi (etap, teg) — `style={{ background: color }}`, bo'sh bo'lsa `var(--color-neutral)`. Kontrast WCAG 2.x formulasi bilan hisoblangan.

**Sirtlar** (pastdan yuqoriga): `chrome` → `bg` → `panel` → `panel-2` → `elevated`.

| Token | To'q (sukut) | Och | Qayerda / kontrast |
|---|---|---|---|
| `chrome` | `#0C0D10` | `#F1F2F5` | ilova qobig'i foni (sidebar ostida, ish maydoni atrofida, ≥768px) |
| `bg` | `#101114` | `#F8F9FB` | ish maydoni (sahifa) foni |
| `panel` | `#17191E` | `#FFFFFF` | karta, jadval, maydon, kanban kartasi |
| `panel-2` | `#1E2128` | `#F1F3F6` | hover, ikkinchi darajali sirt, TabsList, SegmentedControl, secondary tugma, jadval sarlavhasi |
| `elevated` | `#22252D` | `#FFFFFF` | DropdownMenu, Popover, Dialog (shadcn `--popover`) |
| `line` | `#2B2F38` | `#E7E9EE` | karta/jadval chegarasi, ajratuvchi (bezak) |
| `line-soft` | `#23262E` | `#EFF1F4` | eng sokin ajratuvchi (top bar ostidagi chiziq, ichki ajratgich) |
| `input-line` | `#606675` | `#8F95A0` | forma maydoni, select, checkbox chegarasi (shadcn `--input`); hover `border-faint/60`. Maydon foni har doim `panel`: chegara–fon 3.1 (to'q) / 3.0 (och). Forma `panel-2` ustiga qo'yilmaydi (§8) |
| `text` | `#F3F4F6` | `#171923` | asosiy matn (17.2 / 16.6) |
| `muted` | `#A1A6B2` | `#646C7C` | ikkinchi darajali matn, yorliq (panel-2 ustida 6.6 / 4.75) |
| `faint` | `#7C8290` | `#6F7684` | placeholder, ikonka, `kbd`, vaqt. To'q: panel 4.6, bg 4.9, chrome 5.1, **panel-2 4.2**. Och: panel 4.6, **bg 4.3, panel-2 4.1, chrome 4.1**. Kichik matn faqat `panel` (va to'qda `bg`/`chrome`) ustida; `panel-2`/och `bg`/`chrome` ustidagi o'qiladigan matn → `muted` |

**Accent** — yagona, indigo. Faqat asosiy amal, faol/tanlangan holat va fokusda; bezak sifatida emas.

| Token | To'q | Och | Qayerda / kontrast |
|---|---|---|---|
| `primary` | `#6B63E5` | `#635BDB` | asosiy tugma foni, oq matn bilan (4.6 / 5.2). **`#8B83F6` emas** — oq bilan 3.15:1, AA dan o'tmaydi. Matn rangi emas |
| `primary-hover` | `#5F57D9` | `#5148C7` | primary hover/pressed — ikkala rejimda ham **to'qroq** tomonga; oq bilan 5.5 / 6.8 |
| `primary-text` | `#A39DFF` | `#5148C7` | havola, faol matn/ikonka (menyu, tab), joriy etap, `ring` (panel 7.4 / 6.8) |
| `accent-subtle` | `#25233A` | `#F0EFFF` | tanlangan fon: `selected` tugma, chip, avatar, sudrash nishoni; ustidagi matn `primary-text` (6.4 / 6.0) |
| `ring` | = `primary-text` | = `primary-text` | fokus halqasi (§5) |

**Status** — faqat holat ma'nosida (bajarildi/bugun/bo'sh, ogohlantirish/bron/vazifa yo'q, xato/muddati o'tgan/sotilgan, ma'lumot). Faol tab/menyu/segment hech qachon status rangida emas. Har birida matn uchun `*-text` varianti (panel ustida ≥4.5).

| Token | To'q | Och | `*-text` (to'q / och) | Qayerda |
|---|---|---|---|---|
| `success` | `#34B27B` | `#1F9D5C` | `#52C992` / `#137A47` | nuqta, chiziq, `bg-success/12` |
| `warning` | `#E2A33E` | `#D98A0B` | `#EDB65A` / `#95580A` | nuqta, chiziq, `bg-warning/14`. `text-warning` matnda taqiq (ochda past) |
| `danger` | `#E5605A` | `#D2453F` | `#F27A74` / `#B8352F` | nuqta, chegara, `bg-danger/12` |
| `danger-solid` | `#CF433D` | `#C93B36` | — | oq matnli qizil fon (4.6 / 5.1) = shadcn `--destructive`; hover `danger-hover` (`#B83731` / `#B0302C`) |
| `info` | `#5B9BF0` | `#3B7DD8` | `#7DB0F5` / `#2D66B8` | ma'lumot belgisi, `bg-info/12` |
| `neutral` | `#5A606C` | `#B4B9C3` | — | "sotuvda emas", "keyingi vazifa" nuqtasi; ustida `text-text` (5.7 / 8.9) |
| `overlay` | `rgb(5 6 8/.6)` | `rgb(16 17 20/.35)` | — | Dialog/AlertDialog orqa foni (`bg-overlay`) |
| `shadow-c` | `rgb(0 0 0/.45)` | `rgb(16 17 20/.08)` | — | hamma soya shu rangdan (§3) |
| `snow` | `#E6EDFF` | `#7F93B8` | — | faqat qor zarrachasi (§10); matn, ikonka, fonda ishlatilmaydi |
| `highlight` | `rgb(255 255 255/.04)` | `transparent` | — | to'q rejimda soya ichidagi yuqori yorug' chiziq |

Status fonlari yumshoq: `bg-<status>/12` (warning `/14`), ya'ni ~10–14%; ustidagi matn har doim `*-text`. Qizil fon + oq matn faqat `danger-solid`. Shaxmatkadagi to'liq rangli katak (bo'sh/bron) ustida `text-on-stage` (`#12141A`, success ustida 6.8 / 5.3, warning ustida ≥6.6).

**Olib tashlangan tokenlar (15.12.2026):** `card-head`, `card-field`, `card-feed`, `.lead-scope` (lid kartochkasi endi umumiy `panel`/`bg` dan), sariq `stage` (`#FFC861`), `accent` (`#4C8BF7`), 7 rangli avatar palitrasi. Yangi kodda ishlatilmaydi.

## 2. Shrift

- Oila: **Inter** (`@fontsource-variable/inter`, o'z serverimizdan), zaxira `system-ui`. `html { font-feature-settings: "cv02","cv03","cv04","cv11" }` — ochiq raqam va harf shakllari.
- Raqamlar: jadval, summa, KPI — `tabular-nums`.
- `h1–h3` `letter-spacing: -0.011em`.

| Token | O'lcham / qator | Og'irlik | Qayerda |
|---|---|---|---|
| `text-xs` | 12 / 16 | 400–500 | yorliq, vaqt, badge, izoh (12px dan kichik taqiq; yagona istisno — lid kartochkasi tezkor bo'limlarining telefondagi ikonka ostidagi nomi, 10px, §7) |
| `text-sm` | 14 / 20 | 400–500 | **asosiy matn** (TZ), tugma, label, tab, **bo'lim sarlavhasi** (`font-semibold`) |
| `text-base` | 16 / 24 | 400 | telefonda kiritish maydoni (iOS zoom bo'lmasin); Sozlamalar bo'lim nomi |
| `text-lg` | 18 / 28 | 600 | DialogTitle, yon panel sarlavhasi, Sdelkalar top bari voronka nomi, lid kartochkasi ismi (`h1`) (TZ 18px) |
| `text-xl` / `md:text-2xl` | 20 / 24 | 600, `tracking-tight` | **sahifa sarlavhasi** — faqat `PageHeader` orqali |
| `text-kpi` | 28 / 34, `-0.02em` | 600 | **KPI raqami** (Ish stoli, Hisobotlar). Uzun summa (>10 belgi) — `text-xl`, to'liq qiymat `title` da |

- **Katta harfli (uppercase) bo'lim yorliqlari ishlatilmaydi** — bo'lim sarlavhasi `text-sm font-semibold text-text`, guruh nomi `text-xs font-medium text-muted`.
- TZ'dagi 32px KPI → 28px (15.12.2026, buyurtmachi qarori, ixcham ko'rinish).

## 3. Oraliq, burchak, soya, harakat (15.12.2026, buyurtmachi qarori)

- Oraliq 8px karrali: `2`(8) `4`(16) `6`(24) `8`(32). `1`(4px) ikonka-matn orasida, `0.5`/`1.5` faqat komponent ichida.
- Burchak — `--radius: 0.5rem` (8px, TZ):
  | Klass | px | Qayerda |
  |---|---|---|
  | `rounded-sm` | 6 | menyu bandi, kichik ichki element |
  | `rounded-md` | 7 | **tugma, maydon, select, segment bandi, badge, etap chipi, nav bandi** |
  | `rounded-lg` | 8 | Dialog, popover/dropdown, SegmentedControl ro'yxati, toast, ichki blok, kanban ustun ichi |
  | `rounded-xl` | 10 | `Card`, ilova ish maydoni paneli, Vazifalar ustuni, sticky saqlash paneli, chap menyudagi voronkalar paneli (§6) |
  | `rounded-full` | — | avatar, nuqta, teg-chip |
  Boshqa qiymat (`rounded-2xl`, `rounded-[…]`) ishlatilmaydi (shadcn checkbox/tooltip o'qi bundan mustasno).
- **Soya juda yengil**, hammasi `--shadow-c` dan: `shadow-xs` (`0 1px 1px`) — tugma, maydon, segment faol bandi, nav faol bandi; `shadow-sm` — ilova ish maydoni paneli; `shadow-md` — DropdownMenu/popover, toast; `shadow-lg` — Dialog, yon panel, sudralayotgan kanban karta. To'q rejimda `sm/md/lg` ga ichki `highlight` chizig'i qo'shiladi. **`Card` da soya yo'q — faqat `border-line`**.
- Balandlik: tugma/maydon/select `h-9` (36px), kichik `h-8`; nav bandi `h-8`; top bar `h-14` (56px). **Telefonda interaktiv element ≥44px** (§8).
- Zichlik: jadval qatori 40px (`h-10`, katak `px-4 py-2`); telefonda karta-qator ≥56px (`min-h-14`).
- Harakat: hover/fokus/rang `duration-150`, `--ease-out: cubic-bezier(.2,.8,.2,1)`; panel/varaq/Dialog `duration-200`. `prefers-reduced-motion` da o'chadi (§8). Doimiy (tsiklli) harakat faqat yuklanishda va mavsumiy qorda (§10).

## 4. Tailwind v4 ga tushirish (`src/index.css`)

Tartib: (1) bizning tokenlar `:root` (to'q) va `[data-theme="light"]`; (2) shadcn nomlari `:root` da bizning tokenlarga bog'lanadi; (3) `@theme inline` ikkalasini Tailwind rangiga aylantiradi, radius/soya/shrift ham shu yerda.

```css
@import "@fontsource-variable/inter";
@import "tailwindcss";
@import "tw-animate-css";
@custom-variant light (&:where([data-theme="light"], [data-theme="light"] *));
@custom-variant dark (&:where(:root:not([data-theme="light"]) *));

:root { color-scheme: dark; --chrome:#0c0d10; --bg:#101114; --panel:#17191e; --panel-2:#1e2128; --elevated:#22252d;
  --line:#2b2f38; --line-soft:#23262e; --input-line:#606675; --text:#f3f4f6; --muted:#a1a6b2; --faint:#7c8290;
  --primary:#6b63e5; --primary-hover:#5f57d9; --primary-text:#a39dff; --accent-subtle:#25233a;
  /* success/warning/danger/danger-solid/danger-hover/info (+ *-text), neutral, overlay, shadow-c, highlight — §1 */ }
[data-theme="light"] { color-scheme: light; --chrome:#f1f2f5; --bg:#f8f9fb; --panel:#fff; --panel-2:#f1f3f6; --elevated:#fff;
  --line:#e7e9ee; --line-soft:#eff1f4; --input-line:#8f95a0; --text:#171923; --muted:#646c7c; --faint:#6f7684;
  --primary:#635bdb; --primary-hover:#5148c7; --primary-text:#5148c7; --accent-subtle:#f0efff; /* ... §1 */ }

:root {  /* shadcn nomlari → bizning tokenlar */
  --background:var(--bg); --foreground:var(--text); --card:var(--panel); --popover:var(--elevated);
  --primary-foreground:#fff; --secondary:var(--panel-2); --muted-foreground:var(--muted);
  --accent:var(--panel-2); --accent-foreground:var(--text);   /* shadcn hover foni, bizning accent emas */
  --destructive:var(--danger-solid); --border:var(--line); --input:var(--input-line); --ring:var(--primary-text);
  --radius:0.5rem;
}
@theme inline {  /* --color-<token>: var(--<token>) har bir token uchun; qo'shimcha: */
  --color-on-stage:#12141a;            /* shaxmatka to'liq rangli katak matni */
  --font-sans:"Inter Variable","Inter",ui-sans-serif,system-ui,sans-serif;
  --text-kpi:1.75rem; --text-kpi--line-height:2.125rem; --text-kpi--letter-spacing:-0.02em;
  --radius-sm:calc(var(--radius) - 2px); --radius-md:calc(var(--radius) - 1px);
  --radius-lg:var(--radius); --radius-xl:calc(var(--radius) + 2px);
  --shadow-xs:0 1px 1px var(--shadow-c);
  --shadow-sm:0 1px 2px var(--shadow-c), inset 0 1px 0 var(--highlight);
  --shadow-md:0 6px 16px -4px var(--shadow-c), 0 2px 4px -2px var(--shadow-c), inset 0 1px 0 var(--highlight);
  --shadow-lg:0 20px 48px -12px var(--shadow-c), 0 6px 16px -6px var(--shadow-c), inset 0 1px 0 var(--highlight);
  --ease-out:cubic-bezier(0.2,0.8,0.2,1);
}
@utility page-container { margin-inline:auto; width:100%; max-width:90rem; padding:1.25rem 1rem;
  @media (width >= 48rem) { padding:1.75rem 2rem; } }
```

Qoidalar:
- Rejim `<html data-theme>` da, `localStorage` ga yoziladi; sukut — to'q. Almashtirgich top barda (Sun/Moon ikonka-tugma) va profil menyusida.
- `@theme` ga yangi rang faqat token sifatida, ikkala rejim qiymati va kontrast hisobi bilan qo'shiladi.
- shadcn `bg-accent`/`text-accent-foreground` — bu neytral hover (`panel-2`); tanlangan/accent fon kerak bo'lsa — `bg-accent-subtle`.
- `--color-stage` (`= panel-2`) eski nom, yangi kodda ishlatilmaydi.
- `page-container` — har sahifaning ildiz o'rovchisi (max 1440px, chekka 16px telefonda / 32px ≥768px). **Istisno: Sdelkalar (kanban) va Lid kartochkasi** — ular butun ish maydonini egallaydi.
- shadcn komponentlari (`@/components/ui/*`) faqat shu tokenlardan; `btn-*`, `card`, `input` utility klasslari yo'q.

## 5. Komponentlar va holatlar (15.12.2026, buyurtmachi qarori)

**Qaysi biri ishlatiladi:**
- Faqat `@/components/ui/*` dan: `Dialog` (eski `Modal` — o'ram), `AlertDialog` (faqat `useConfirm()` orqali), `DropdownMenu`, `Tabs`, `Tooltip`, `Checkbox`, `Switch`, `Select`, `Input`, `Textarea`, `NativeSelect`, `Card`, `Label`, `Badge`. O'z-o'zidan yozilgan oyna, menyu, tab (`role="tab"` qo'lda), segment — taqiq. Yagona istisno — chap menyudagi voronkalar paneli (§6): u `role="menu"` emas, ochiladigan navigatsiya.
- **Tugma** — faqat `Button`. Havola/`<label>` tugma ko'rinishida — `buttonVariants()` + `data-slot="button"`.
- **Sahifa darajasidagi almashtirgich — faqat `SegmentedControl`** (Ish stoli davri, Shartnomalar, Qo'ng'iroqlar, To'lovlar, Uchrashuvlar, Hisobotlar, Kanban/Ro'yxat, Vazifalar telefonda). Lid lentasi filtri — `Tabs` (default, band `text-xs`), chunki u ostidagi lenta panelini almashtiradi. Sahifa bo'limlari (Sozlamalar mobil, Hisobotlar, Ish stoli "Batafsil", lid kartochkasi) — `TabsList variant="line"`.
- **Forma ichidagi tanlov** (Ha/Yo'q, keyingi qadam, variant) — `Button variant={on ? 'selected' : 'outline'}` + `aria-pressed`. Teg/variant chip — §5 jadvalidagi "Chip" qoidasi.

**Fokus:**
- Tugma, segment, nav, havola-plitka: `focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none` — fonga 3.3–4.0:1 (`/50` va undan past yolg'iz ishlatilmaydi).
- Maydon (Input/Textarea/Select/NativeSelect) va Checkbox/Switch: `focus-visible:border-ring` (to'liq rang, fonga 6.8–7.9 — asosiy ko'rsatkich) + `ring-[3px] ring-ring/20`.
- Utility'siz element (`a`, `button`, `[role=tab]`, `summary`, checkbox/radio) — global `:focus-visible { outline:2px solid var(--ring); outline-offset:2px }`.
- Menyu bandida fokus = `bg-panel-2` foni. `outline-none` faqat ring bilan birga.

| Komponent | default | hover | faol/tanlangan | disabled | error | loading |
|---|---|---|---|---|---|---|
| Button `default` | `bg-primary text-white shadow-xs` + ichki `inset 0 1px 0 rgb(255 255 255/.14)`, `h-9 rounded-md font-medium` | `bg-primary-hover` | shu | `opacity-50 pointer-events-none` | `aria-invalid` → `border-destructive` | `Spinner` + matn, `disabled`, `aria-busy`, kenglik o'zgarmaydi |
| `outline` | `border-line bg-panel text-text shadow-xs` (to'q: `bg-panel-2/50`) | `bg-panel-2` | — | shu | — | shu |
| `secondary` | `bg-panel-2 text-text` | `bg-line` | — | shu | — | shu |
| `ghost` / ikonka | `text-muted`; ikonka-tugma `size-9`/`icon-sm` 32px, **`aria-label` majburiy** | `bg-panel-2 text-text` | — | shu | — | shu |
| `selected` | `border-primary/50 bg-accent-subtle text-primary-text shadow-xs` — faqat forma tanlov tugmasi, `aria-pressed` bilan | — | — | shu | — | — |
| `destructive` | `bg-danger-solid text-white shadow-xs` | `bg-danger-hover` | — | shu | — | shu |
| `link` | `text-primary-text` | `underline` | — | — | — | — |
| Maydon | `h-9 rounded-md border-input bg-panel shadow-xs` (ikkala rejimda `bg-panel`), placeholder `text-faint`, telefonda `text-base` | `border-faint/60` | fokus: `border-ring ring-[3px] ring-ring/20` | `opacity-50 cursor-not-allowed` | `aria-invalid` → `border-danger ring-danger/20` + `FieldError` | o'ngda spinner |
| Card | `rounded-xl border border-line bg-panel` — **soyasiz**, padding chaqiruvchida | bosiladigan bo'lsa `hover:bg-panel-2/50` yoki `hover:border-input` | — | — | — | `Skeleton` (`bg-panel-2 animate-pulse`) |
| Badge | `rounded-md px-1.5 py-0.5 text-xs font-medium`; variantlar: `default` (`bg-accent-subtle text-primary-text`), `success` (`bg-success/12 text-success-text`), `warning` (`bg-warning/14 text-warning-text`), `danger` (`bg-danger/12 text-danger-text`), `info` (`bg-info/12 text-info-text`), `neutral` (`bg-panel-2 text-muted`). Ma'no: «Nofaol»/«O'chirilgan»/«O'tkazib yuborildi» — `neutral`; xato, «Token yo'q» — `danger`; kutilmoqda — `info`; bajarildi/yaratildi — `success`; cheklov («Lid olmaydi») — `warning` | `[a&]` bo'lsa yengil fon | — | — | — | — |
| Chip/teg (tanlov) | `rounded-full` (yoki ro'yxatda `rounded-lg`) `border-line text-muted` | `text-text` / `bg-panel-2` | **`bg-accent-subtle text-primary-text font-medium ring-1 ring-primary/40`** (ramka o'rniga ring — o'lcham sakramaydi), `aria-pressed` | `opacity-50` | — | — |
| StageBadge | `h-6 px-2 rounded-md bg-panel-2 text-xs font-medium text-text` + chapda `size-2 rounded-full` etap rangi nuqtasi (`aria-hidden`) | bosiladigan bo'lsa `bg-line` | — | — | — | — |
| Avatar | **neytral**: `rounded-full bg-accent-subtle text-primary-text font-semibold ring-1 ring-line ring-inset` + bosh harflar; rangli palitra yo'q | — | — | — | — | — |
| Dialog | `bg-elevated rounded-lg border shadow-lg`, overlay `bg-overlay`; `DialogTitle` 18px; X `aria-label="Yopish"` | — | birinchi maydonga fokus, Esc, fokus qaytadi | — | tepada `ErrorBox` | yuborishda spinner |
| AlertDialog | sarlavha savol ("Lid #1 o'chirilsinmi?"), `Description` — nima o'chadi, qaytadimi; `Bekor` (chapda, birinchi fokus) · amal (o'ngda, xavfli bo'lsa `destructive`) | — | Esc = Bekor; overlay bosilganda yopilmaydi | — | — | amal tugmasida spinner |
| DropdownMenu | `bg-elevated rounded-lg shadow-md`, band `h-8 rounded-sm` (telefonda 44px) | fokus `bg-panel-2` | — | `opacity-50` | xavfli band `text-danger-text`, fokus `bg-danger/12` | — |
| Tabs `line` | nofaol `text-muted`, faol `text-text` + tagida 2px `bg-primary-text` | `text-text` | — | `opacity-50` | — | — |

**Umumiy komponentlar** — `src/components/` da, sahifada qayta yozilmaydi:

| Komponent | Qoida |
|---|---|
| `PageHeader` | `title` (h1, `text-xl md:text-2xl font-semibold tracking-tight`), ixtiyoriy `description` (`text-sm text-muted mt-1`), o'ngda `children` (amallar, `gap-2`). Pastda `mb-6`. Sahifada qo'lda `h1` yozilmaydi (Sdelkalar top bari va lid kartochkasidan tashqari) |
| `SegmentedControl` | Radix `ToggleGroup` `type="single"` (bo'sh tanlov yo'q), `aria-label` majburiy. Ro'yxat `h-9 p-[3px] rounded-lg bg-panel-2`; band `rounded-md px-3 text-sm font-medium text-muted`, hover `text-text`; faol `bg-panel text-text shadow-xs` (to'q: `bg-line`); ixtiyoriy `count` (`text-xs text-muted tabular-nums`). Faol band hech qachon `primary`/status rangida emas. Sig'masa `overflow-x-auto` |
| KPI qatori | **Bitta `Card`**: `grid gap-px overflow-hidden bg-line` (katak orasidagi 1px chiziq — `line`), katak `bg-panel px-5 py-4`: yorliq `text-sm text-muted`, raqam `mt-2 text-kpi font-semibold tabular-nums`, izoh `mt-1 text-xs text-muted truncate`. Bosiladigan katak — `Link`, hover `bg-panel-2/50`, o'ng burchakda `ArrowUpRight` (hover'da). Ish stoli `Kpi`, Hisobotlar `StatGrid`/`Stat` — bir xil. Alohida soyali plitkalar yo'q |
| `Empty` | ikonka plitkasi (`size-10 rounded-lg bg-panel-2 text-muted`, ikonka 18px) + sarlavha (`text-sm font-medium`) + `hint` — nima qilish kerak (`text-xs text-muted max-w-sm`) + `action` (`Button outline sm`, bir nechta bo'lsa `flex-wrap justify-center gap-2`). `py-10` markazda. Bo'sh holatda sahifa/bo'lim tepasidagi amal qatori (son + «Qo'shish») yashiriladi — amal faqat `Empty` ichida. Filtr natijasi bo'sh bo'lsa — matn filtrni nomlaydi, `action` yo'q |
| `SearchInput` | `Input` + chapda `Search` (`text-faint`, `aria-hidden`); debounce 300ms; qiymat URL'da (`?q=`); X `aria-label="Qidiruvni tozalash"`; Esc tozalaydi |
| `Pagination` | chapda "1–50 / 214" (`text-sm text-muted tabular-nums`), o'ngda `Oldingi`·`Keyingi` (`outline sm`); sahifa URL'da |
| `toast()` | `lib/toast`; pastda o'rtada, `bg-panel border rounded-lg shadow-md`, 5s; xato `role="alert"`, qolgani `role="status"`; ko'pi bilan 3 ta |
| `DataTable` | `Card` ichida; `thead` `sticky bg-panel-2 text-xs font-medium text-muted` (uppercase emas); qator `h-10`, hover `bg-panel-2`; saralash faqat API `ordering` bor ustunda, `aria-sort`; qator amallari hover/`focus-within` da. Raqam/summa/sana `text-right tabular-nums`, bo'sh "—". <768px — karta-qator `min-h-14` |
| `FieldError` | `mt-1.5 text-xs text-danger-text`, maydonda `aria-describedby` + `aria-invalid`; aniq matn |
| `PhoneInput` / `MoneyInput` | §9 formati; `inputMode` mos; API'ga toza qiymat |
| `ListSkeleton` | qator shaklida, 6–8 qator; 300ms dan qisqa yuklanishda ko'rinmaydi (`skeleton-delay`) |
| Saqlanmagan o'zgarish | `lib/useUnsavedGuard(dirty, message, opts)` (`useBlocker` → `useConfirm()` + `beforeunload`) — har tahrir formasida. Sahifa ichida bo'limlar `?tab=` bilan almashsa — `{ search: true }` (masalan Umumiy sozlamalar) |
| Saqlash paneli (sahifa formasi) | Doimiy pastki «Saqlash» tugmasi yo'q. Faqat `dirty` bo'lganda forma oxirida `sticky bottom-4 z-10 rounded-xl border-line bg-elevated px-4 py-2.5 shadow-lg`, `role="status"`: chapda «Saqlanmagan o'zgarishlar bor» (`text-sm text-muted`), o'ngda «Bekor qilish» (`ghost sm`, boshlang'ich qiymatga qaytaradi) · «Saqlash» (`default sm`, jarayonda `disabled aria-busy` + lucide `Loader2 animate-spin aria-hidden` — `ui.tsx` dagi `Spinner` primary fon ustida ko'rinmaydi; Sheet'dagi yuklash tugmasi ham shunday). Saqlangach ~2.5s `Check` + «Saqlandi» (`text-success-text`), keyin yo'qoladi. Xato — panel ustida `ErrorBox` |
| Nusxa olish | Faqat `lib/useCopy()` (`copied`/`copy(key, text)`; brauzer ruxsat bermasa — xato toast). `Copy` ikonka-tugma yoki `outline sm`; bosilgach 2s `Check` (`text-success-text`) + «Nusxa olindi», `aria-label` o'zgarmaydi. Uzun texnik qiymat (URL, token) qatorda matn sifatida ko'rsatilmaydi — faqat nusxa tugmasi (`title` da to'liq qiymat) va tahrir panelida `Input readOnly font-mono text-xs` + yonida nusxa tugmasi |
| Birlikli son maydoni | `Input type=number inputMode=numeric tabular-nums` `w-28 pr-11`, birlik («daq», «kun», «%») input ichida o'ngda (`absolute right-3 text-sm text-muted`, `aria-hidden`). Label'da qavsli birlik yozilmaydi; birlik izohda yoki label ma'nosida |

- **Xato bloki**: `bg-danger/12 border-danger/40 text-danger-text` + "Qayta urinish".
- **Tasdiq**: o'chirish/bekor qilish — `useConfirm()`, `window.confirm` emas.
- **Yuklanish**: kontent shaklidagi skeleton, butun ekranli spinner emas.

## 6. Ekran skeleti (15.12.2026, buyurtmachi qarori — ramkali qobiq)

- **Qobiq (≥768px)**: ildiz `bg-chrome`. Chapda sidebar **chegarasiz**, to'g'ridan-to'g'ri `chrome` ustida, kengligi 240px (`15rem`), yig'ilganda 64px (`4rem`, `--sidebar-w`, `localStorage['uycrm.sidebar']`). O'ngda ish maydoni — ichki panel: `bg-bg md:my-2 md:mr-2 md:rounded-xl md:border md:border-line md:shadow-sm`, ichida top bar va sahifa. Telefonda `chrome` yo'q, ildiz `bg-bg`.
- **Menyu guruhlari** (TZ tartibi): **Ish** — Ish stoli · Sdelkalar (yonidan voronkalar paneli ochiladi, quyida) · Uchrashuvlar · Vazifalar · Qo'ng'iroqlar; **Sotuv** — Mijozlar · Shaxmatka · Shartnomalar · To'lovlar; **Tahlil** — Hisobotlar; **Tizim** — Sozlamalar. Guruh nomi `text-xs font-medium text-muted` (uppercase emas), `role="group" aria-labelledby`. Rolga ruxsat yo'q band va bo'sh guruh ko'rinmaydi. Chat menyudan yashirin (API yo'q).
- **Nav bandi**: `h-8 rounded-md text-sm`, Lucide ikonka **18px `strokeWidth={1.75}`** `text-faint` (hover `text-muted`) + nom. **Faol** (`aria-current="page"`): `bg-panel font-medium text-text shadow-xs ring-1 ring-line ring-inset` (to'q: `bg-panel-2`, ring yo'q), ikonka `text-primary-text`. Chapdagi rangli chiziq va `bg-primary/15` yo'q. Fokus §5. **Plita sidebar'da doim bitta** — joriy bo'limda.
- **Nomlash (24.12.2026, buyurtmachi amoCRM «Сделки» kabi bo'lim so'radi)**: bo'lim — «Sdelkalar» (menyu, pastki menyu, «Sdelkalar ro'yxatiga qaytish»), yozuv — «lid» («+ Lid», «ochiq lid», hisobot ustunlari). Bo'lim nomi kodda bitta konstantada.
- **Voronkalar paneli** (24.12.2026, buyurtmachi qarori: ro'yxat band ostidan emas, menyu **yonidan** ochiladi). Sidebar ochiq va yig'ilgan holatda aynan bitta panel. Shart: faol voronka ≥2 yoki ROP; aks holda «Sdelkalar» — oddiy havola, panelsiz.
  - **Band**: bitta `Link` (alohida yoyish tugmasi yo'q), o'ngda belgidan keyin `ChevronRight` 16px `text-faint` `aria-hidden`; yig'ilganda faqat ikonka + nuqta, `title` yo'q (panelni to'sadi). `/leads*` da plita bandda; boshqa sahifada panel ochiq tursa — `bg-panel-2/70 text-text`. Joriy voronka nomi sidebar'da yozilmaydi — u sahifa sarlavhasida va panelda.
  - **Bosish = o'tish + panel** (sichqoncha, sensor, Enter bir xil). Boshqa sahifadan: oxirgi ochilgan voronkaga o'tadi (`localStorage['uycrm.nav.pipeline']`; yo'q yoki nofaol bo'lsa — birinchisi) va panel ochiladi. `/leads` ning o'zida: o'tish yo'q (filtr saqlanadi), sichqonchada panel ochiq qoladi, sensor/klaviaturada ochadi-yopadi. Ctrl/⌘+bosish — oddiy havola.
  - **Hover** — faqat `pointerType === 'mouse'`: 150ms dan keyin ochiladi, band yoki paneldan chiqqach 300ms dan keyin yopiladi (qaytsa bekor). Hover'da ochilgan panelni bosish yopmaydi. Hover — qulaylik, yagona yo'l emas.
  - **Joy**: `fixed left-(--sidebar-w) z-40 w-64` — sidebar o'ng chetidan, `top` = «Sdelkalar» bandining yuqori cheti (ochilganda o'lchanadi). **Balandlik tarkibga qarab** (24.12.2026, buyurtmachi qarori), `max-height: calc(100dvh - top - 0.5rem)`; sig'masa faqat ro'yxat scroll bo'ladi, sarlavha va pastki amallar doim ko'rinadi. Kontent **ustini qoplaydi, surmaydi**; orqa fon qoraytirilmaydi. `flex flex-col rounded-xl border border-line bg-elevated shadow-lg` — ikkala mavzuda shu tokenlar.
  - **Tarkib**: (1) sarlavha `h-11 shrink-0 px-4 text-sm font-semibold border-b border-line-soft`, «Sdelkalar», `h*` emas; (2) voronkalar `ul`, `min-h-0 overflow-y-auto overscroll-contain relative p-2 space-y-0.5`; (3) faqat ROP, scroll'dan tashqarida: `shrink-0 border-t border-line-soft p-2` — «Voronka qo'shish» (`Plus`, `NewPipelineSheet`; yaratilgach unga o'tadi) va «Voronkalarni sozlash» (`Settings2`, `/settings?tab=stages`). Qidiruv yo'q.
  - **Qator**: `Link h-9 pointer-coarse:h-11 rounded-md px-2 gap-2 text-sm` — nom `truncate` (`title` = «Rus tili — 24 ta ochiq lid») · ochiq lidlar soni `text-xs text-muted tabular-nums` (0 ham yoziladi, >999 — «999+»; `sr-only` «24 ta ochiq lid»). Hover `bg-panel-2`. **Joriy**: `bg-accent-subtle font-medium text-primary-text` (6.4 / 6.0; son `muted` 6.2 / 4.65) + `aria-current="page"`, ochilganda `scrollIntoView({ block: 'nearest' })`. Nav plitasi bu yerda ishlatilmaydi (`elevated` ustida ko'rinmaydi). Fokus halqasi `ring-inset`. Sonlar yalang'och = hajm; «yangi» belgisi faqat sidebar bandida.
  - **O'tish**: qator filtr va sahifani tozalaydi, `view` saqlanadi (`/leads` ichida). Joriy qator bosilsa — faqat yopiladi.
  - **Yopilish**: qator yoki pastki amal tanlanganda darhol; Esc; tashqariga bosish; fokus band va paneldan chiqqanda (`relatedTarget` bo'sh bo'lsa — yo'q); sichqoncha ketganda (300ms); sidebar yig'ilganda/yoyilganda. Ochiq/yopiq holat saqlanmaydi.
  - **Aria va fokus**: bandda `aria-expanded`, `aria-controls="nav-pipelines"`, `aria-current="true"` (`/leads*`), `aria-label` «Sdelkalar, 3 ta yangi»; `aria-haspopup` yo'q. Panel `id="nav-pipelines"`, `ul aria-label="Voronkalar"`. Ochilganda fokus bandda qoladi, keyingi Tab — paneldagi birinchi qator; fokus tuzog'i yo'q. Esc: fokus panelda bo'lsa bandga qaytadi.
  - **Harakat**: ochilish `animate-in fade-in-0 slide-in-from-left-1 duration-150 ease-out`, yopilish animatsiyasiz; `prefers-reduced-motion` da o'chadi (§8).
  - **Yuklanish/xato/bo'sh**: 3 ta skeleton qator (`skeleton-delay`); xato — «Voronkalar yuklanmadi» + «Qayta urinish» (`ghost sm`); son kelmasa joyi bo'sh, 0 yozilmaydi; ROP'da voronka yo'q — «Hali voronka yo'q» (`text-sm text-muted`) + pastki amallar.
  - **Kodda**: Radix emas — `PipelineNav` ning `<li>` ichida, `Link` dan keyin oddiy `div`. `fixed` bo'lgani uchun `nav` ning `overflow` i kesmaydi, Tab tartibi tabiiy, `<li>` dagi `onPointerEnter/Leave` va `onBlur` bandni ham, panelni ham qamraydi. Shart: `aside`/`nav`/`li` da `transform`, `filter`, `contain` bo'lmasin. `DropdownMenu` yaramaydi: fokusni tortadi va strelka navigatsiyasini talab qiladi, hover'da xalaqit beradi.
- **Voronkalar menyusi** (faqat Sdelkalar sarlavhasidagi almashtirgich, hamma o'lchamda; telefonda voronka shu yerdan tanlanadi) — `DropdownMenu`: yorliq «Voronkalar» · bandlar (nom `truncate` · son · `Check` ustuni, tanlanmaganda `invisible` — sonlar tekis tursin; joriysida `aria-current`), `max-h-72` scroll · ROP'da ajratgich, «Voronka qo'shish», «Voronkalarni sozlash». Telefonda band `min-h-11`. Bu yerdan o'tish filtrlarni saqlaydi (etapdan tashqari).
- **Menyu belgilari ma'noga qarab** (TZ "qizil belgi" dan chekinish, 15.12.2026, buyurtmachi qarori — hamma narsa qizil bo'lsa ogohlantirish yo'qoladi): Sdelkalar (yangi) — neytral `bg-panel-2 text-muted ring-1 ring-line`; Vazifalar (muddati o'tgan) — `bg-danger/12 text-danger-text`; To'lovlar (tasdiq kutmoqda) — `bg-warning/14 text-warning-text`. Yig'ilgan menyuda — ikonka burchagida shu ma'nodagi nuqta (`bg-primary-text` / `bg-danger` / `bg-warning`). Son va ma'nosi `aria-label` da ("3 ta muddati o'tgan").
- **Top bar (≥768px)**: `h-14 border-b border-line-soft px-4 lg:px-6`, fon — ish maydoni. Chapda global qidiruv tugmasi (`h-8 max-w-xs`, placeholder `text-faint`, o'ngda `kbd` "⌘K"/"Ctrl K"; `/` va `Ctrl/⌘+K` ochadi → command palette Dialog). O'ngda tartib bilan: mavzu almashtirgich (Sun/Moon ikonka-tugma) · `NotificationBell` · vertikal ajratgich · **"+ Lid"** (`Button default size=sm`, `Plus`) · profil menyusi (avatar, `aria-label="Profil menyusi"` → ism, rol, mavzu, "Chiqish").
- **Sahifa sarlavhasi**: `PageHeader` (§5) — bo'lim nomi, ixtiyoriy tavsif, o'ngda sahifa amallari (`SegmentedControl`, filtr, "+ Qo'shish").
- **Sdelkalar top bari** (istisno, butun kenglik): voronka nomi `h1 text-lg font-semibold` — voronka ≥2 yoki ROP bo'lsa Voronkalar menyusini ochadi (hamma o'lchamda) · Kanban/Ro'yxat `SegmentedControl` · `SearchInput` · filtr (faol son bilan) · jami son va summa (`text-muted tabular-nums`) · o'ngda "+ Qo'shish".
- **Scroll konteynerlari** (`main`, lid kartochkasi chap paneli va boshqa `overflow-*-auto` ichki panellar) **`relative` bo'lishi shart**: Radix `Select` yashirin `<select>` ni `position:absolute` bilan chiqaradi — joylashuv konteyneri bo'lmasa u hujjatni cho'zadi va butun oyna (sidebar bilan) scroll bo'ladi. `Sheet`/`Dialog` ichida `fixed` ota konteyner shu vazifani bajaradi. Butun oyna (`body`) hech qachon scroll bo'lmaydi.
- **Telefon (<768px)**: tepada `h-14 bg-panel border-b` — sarlavha + qidiruv ikonkasi (`aria-label="Qidirish"`) + qo'ng'iroqcha + `+` (`aria-label="Lid qo'shish"`). Pastda menyu `h-14` + safe-area, 5 band (Ish stoli, Sdelkalar, Uchrashuvlar, Vazifalar, "Yana"; voronka sarlavhadagi menyudan tanlanadi, pastki menyuda yo'q), ikonka 20px `strokeWidth 1.75`, yorliq `text-xs font-medium`, faol `text-primary-text`. "Yana" — pastdan chiqadigan varaq (guruhlar, profil, mavzu, Chiqish).

## 7. Ekranlar bo'yicha qoidalar

- **Etap ko'rsatilgan har joyda** — `StageBadge` (§5).
- **Inline maydon** (lid kartochkasi, `CustomFieldInput inline`, QuickInfo): tinch holatda ramkasiz va fonsiz (`border-transparent bg-transparent`), bo'sh qiymat «—» (`placeholder:text-faint`); ustiga borganda `hover:border-line hover:bg-panel-2/50`, fokus/ochiqda `border-ring bg-panel-2` + ring. **Telefonda (`max-md`) hover yo'q — doim ramka `max-md:border-input`** (panel ustida ~3:1; `line`/`line-soft` ko'rinmaydi, 1.2:1), tahrirlanadigan joy sezilsin. Faqat kartadagi inline maydonlarga; oyna va yon panel formalarida oddiy shadcn `Input`.

**Kanban.** Ustun `w-[280px] md:w-72`, fonsiz. **Sarlavha: etap rangidagi nuqta (`size-2 rounded-full`) + nom (`text-sm font-medium`) + son (`text-xs font-medium text-muted tabular-nums`)**, o'ngda «+» (tez qo'shish, `aria-label`); ostida summa (`text-xs text-muted`, 0 bo'lsa §9 bo'yicha "0 so'm"). Tepadagi rangli chiziq va sariq son belgisi yo'q (TZ "rangli chiziq" → nuqta, 15.12.2026). Karta (`bg-panel border-line rounded-lg`, hover `border-input`): ism, summa, manba, teglar (≤3 + "+N"), **vazifa holati — muddat yonidagi `size-1.5` nuqta**: qizil (`bg-danger`) muddati o'tgan, yashil (`bg-success`) bugun, kulrang (`bg-neutral`) keyingi, sariq (`bg-warning`) vazifa yo'q; muddati o'tganda matn ham `danger-text`, holat `aria-label`/matnda. Karta chetidagi to'liq balandlikdagi chiziq yo'q. Sudrashda `rotate-1 shadow-lg ring-2 ring-primary/60`, nishon ustun `bg-accent-subtle ring-2 ring-primary/30`. Majburiy maydonli etap — kichik oyna, to'ldirilmaguncha o'tmaydi. Yopiq etaplar — sudrashda pastda zona (`border-dashed`, `won` — `success`, qolgani — `danger`). Telefonda ustunlar yonga suriladi (`snap-x`), "Etap" menyusi bor.

**Lid kartochkasi.** Chap menyu joyida; kartochka butun ish maydonini egallaydi, `page-container` siz. Chap panel `bg-panel md:w-[400px] xl:w-[440px] md:border-r border-line`; o'ng qism (lenta) `bg-bg`. Ranglar umumiy tokenlardan (alohida kartochka tokenlari yo'q).
- Sarlavha: orqaga; ism (`h1 text-lg font-semibold`), ostida bitta qatorda telefon · #ID (`text-sm text-muted tabular-nums`, ajratgich « · » va #ID `text-faint`); «⋯» menyusi. Teglar ism bilan bir chiziqdan (`pl-9`) boshlanadi; alohida «#ID + teglar» qatori yo'q.
- Etap: ramkasiz tugma — voronka nomi `text-xs text-muted`; etap nomi oldida etap rangidagi nuqta (`size-2 rounded-full`, StageBadge bilan bir xil), nom `text-base font-semibold`, yonida «N kun» belgisi (`rounded-md bg-panel-2 px-1.5 text-xs text-muted`, qavssiz, `aria-hidden`) + ▾ → `DropdownMenu`; tugma `aria-label` = «Etap: <nom>, N kundan beri. O'zgartirish»; ostida jarayon chizig'i (`h-1` bo'laklar).
- Tablar `TabsList variant="line"`: Asosiy | Fayllar | Ofis.
- Maydon guruhi sarlavhasi **sokin**: `text-xs font-medium text-muted` (uppercase va `primary-text` emas). Maydonlar — §7 «Inline maydon».
- O'ng qism, yuqori qator (`bg-panel border-b`) — lenta filtri va tezkor bo'limlar **bitta qatorda**: chapda filtr `Tabs`; o'ngda (`ml-auto`, `role="toolbar"`) tezkor bo'limlar Skript · Qo'ng'iroqlar · Uchrashuvlar · Sotuv · To'lov — `Button ghost sm` + `aria-label`, faol — `secondary` + `aria-pressed` → yon panel 360px. Ko'rinish: **md–2xl** faqat ikonka + shadcn `Tooltip`; **2xl** ikonka + nom (tooltip yo'q); **telefon** — qator o'raladi, filtr to'liq kenglikda, ostida tezkor bo'limlar qatori `w-full`: har tugma `flex-1 flex-col h-12` (48px), ikonka + ostida nom (`text-[10px] tracking-tight truncate`), tooltip yo'q. ≥768px eng o'ngda chap chiziq (`border-l border-line`) bilan ajratilgan «Qo'ng'iroq» (`Button sm`, default). «Qo'ng'iroq» nomi faqat qo'ng'iroq qilish tugmasida; tarix bo'limi — «Qo'ng'iroqlar».
- Lenta (eskisi tepada): qo'ng'iroq voqeasi `PhoneCall` ikonkasi bilan, boshqa tizim voqealari `History`; oxirida rejadagi vazifalar; vazifa yo'q bo'lsa `warning` eslatma + "Vazifa qo'yish"; takror raqam — `danger` ogohlantirish; pastda yozish paneli (`bg-panel border-t`).
- Vazifa doirasi (24px, teginish 44px) bosilsa — bajarildi, matn chiziladi.
- Telefonda «Ma'lumotlar» | «Faoliyat», to'liq ekran. Qo'ng'iroq tugmasi bir vaqtda bitta: «Ma'lumotlar» da pastda qotirilgan katta tugma (`fixed bottom-0 bg-panel border-t p-3`, `block`); «Faoliyat» da sarlavhada yashil ikonka-tugma (`size-11` 44px, `text-success-text`) — pastda yozish paneli turadi.

**Filtr paneli.** Keng panel, 3 ustun: chap — tayyor filtrlar; o'rta — maydonlar; o'ng — teglar (nuqta + nom + son `text-xs text-muted tabular-nums`, tanlangan — §5 chip qoidasi). Pastda "Tozalash" (ghost), "Qo'llash" (default). Telefonda pastdan varaq.

**Vazifalar.** ≥1024px uch ustun: Muddati o'tgan · Bugun · Keyingi (Ertaga/Keyinroq). Ustun — yumshoq sirt `rounded-xl bg-panel-2/50` (to'q: `bg-panel/50`), sarlavha: status nuqtasi (`bg-danger`/`bg-success`/`bg-neutral`) + nom + son; rangli yuqori chiziq yo'q. Ichida vazifa kartalari `bg-panel`. Telefonda `SegmentedControl` (nuqta + son, faol band neytral), ustun sarlavhasi takrorlanmaydi. "Bajarilganlar" — `outline`/`secondary` + `aria-pressed`.

**Ish stoli (15.12.2026, buyurtmachi qarori — axborot ierarxiyasi).** `PageHeader` o'ngida «Rejalar» (ROP); ostida filtr qatori: davr `SegmentedControl` · voronka · xodim · loyiha (pastda «Voronka tanlovi»). Tartib:
1. **KPI qatori** (§5), 4 ta: Yangi lidlar · Uchrashuvlar · Sotuvlar · Tushum (qo'shimcha valyuta — izohda). `grid-cols-2 lg:grid-cols-4`. Lidga oid raqam — havola (TZ: raqam bosilsa ro'yxat).
2. **"Diqqat talab qiladi"** ro'yxati (muddati o'tgan vazifalar, vazifasiz lidlar, ishlov berilmagan lidlar, javobsiz qo'ng'iroqlar; son 0 bo'lmasa ajralib turadi, har qator — havola) + yonida **Voronka**.
3. **Oylik reja** + **"Batafsil"** — `TabsList variant="line"`: Manbalar · Lidlar · Qo'ng'iroqlar · Yo'qotishlar.
4. **Xodimlar jadvali** (faqat ROP).
Hech bir ko'rsatkich olib tashlanmagan — ikkinchi darajalilari tablarga ko'chgan. Bo'lim sarlavhasi `text-sm font-semibold`. Diagramma: ustun/chiziq `bg-primary/80` foni `bg-panel-2`, reja bajarilishi `success`; son har doim matnda.

**Voronka tanlovi — Ish stoli va Hisobotlar (24.12.2026).**
- **Joyi**: davr/xodim filtrlari qatorida, `SelectField aria-label="Voronka"`, tartib: **Voronka · Xodim · Loyiha** (Ish stolida o'ngdagi guruhda, Hisobotlarda davrdan keyin, hamma tabda). Faqat faol voronka ≥2 bo'lsa ko'rinadi, hamma rolga; ro'yxatda foydalanuvchi ko'radigan faol voronkalar. Uzun nom `sm:max-w-56 truncate`.
- **Qiymat**: birinchi band va sukut — «Barcha voronkalar» (URL'da parametr yo'q); tanlansa `?pipeline=<id>`, tab va davr almashganda saqlanadi, brauzerda eslab qolinmaydi, chap menyudagi voronkaga bog'liq emas. Noma'lum yoki nofaol id — «Barcha voronkalar». Hech bir blok jimgina birinchi voronkani ko'rsatmaydi.
- **Etapga bog'liq bloklar, «Barcha voronkalar» da** — etaplar qo'shilmaydi, o'rniga voronkalar kesimi:
  - Ish stoli «Voronka» bloki → sarlavha «Voronkalar», har voronkaga bir qator: nom · ochiq lidlar · summa · davrda kelgan · sotuvga yetgan (%). Telefonda nom · ochiq lidlar · sotuvga yetgan.
  - Prognoz → yuqoridagi ko'rsatkichlar hamma voronka yig'indisi (har voronka o'z ehtimollari bilan hisoblanib qo'shiladi); jadval «Voronkalar bo'yicha»: voronka · ochiq lidlar · summasi bor · summa · kutilgan sotuv, oxirida «Jami». Ehtimol ustuni yo'q.
  - Qator — `Link`, shu voronkani tanlaydi (`?pipeline=<id>`, tarixga yoziladi — «Orqaga» qaytaradi) va etaplar ochiladi. Nofaol voronka davrda lidi bo'lsagina, `neutral` Badge «Nofaol» bilan, havolasiz — jami mos tursin.
  - Yo'qotishlarda «Qaysi etapda» — nomi bir xil etaplar qo'shiladi; tagida `text-xs text-muted`: «Bir xil nomli etaplar birga hisoblangan».
- **Voronka tanlanganda** lid orqali bog'langan hamma narsa torayadi: lidlar, vazifalar, uchrashuv, sotuv, tushum, moliya, yo'qotish, portret, xodimlar jadvali va KPI (hamma ustun birga). Qo'ng'iroqlar — faqat shu voronka lidiga bog'langanlari; «Batafsil → Qo'ng'iroqlar» ostida izoh: «Lidga bog'lanmagan qo'ng'iroqlar kirmaydi».
- **Voronkaga bo'linmaydigan ma'lumot** noto'g'ri nisbat bermasin:
  - Oylik reja bloki joyida qoladi, chiziqlar o'rniga `Empty`: «Reja voronkalarga bo'linmaydi», `hint` «Reja bajarilishi hamma voronka bo'yicha hisoblanadi.», `action` «Barcha voronkalar» (`outline sm`, tanlovni tozalaydi). «Bu oy uchun reja yo'q» va «Reja qo'yish» bu holatda chiqmaydi.
  - KPI qatoridagi «Reja: …» izohlari, xodimlar jadvali va KPI tabidagi reja/foiz yashiriladi, faqat fakt. KPI tabi izohi: «Voronka tanlangan: reja voronkalarga bo'linmaydi, shuning uchun ko'rsatilmaydi.»
  - Marketing: xarajat va narxlar «—», izoh: «Voronka tanlangan: reklama xarajati voronkalarga bo'linmaydi, shuning uchun narxlar ko'rsatilmaydi.» (xodim tanlangandagi qoida kabi).
- **Raqam → ro'yxat**: havola doim tanlovni olib o'tadi: `/leads?view=list&pipeline=<id>`, «Barcha voronkalar» da `pipeline=all`. `all` — faqat ro'yxat ko'rinishi: sarlavha «Barcha voronkalar», jami — ro'yxat soni (summa yo'q), etap ustunida etap ostida voronka nomi (`text-xs text-muted`), etap filtri va ommaviy «Etap» amali yo'q; Kanban bosilsa birinchi voronka ochiladi. Panel va menyu ro'yxatida `all` yo'q. Voronka tanlangan, lekin manzil sahifa voronka bo'yicha filtrlay olmasa (`/calendar`, `/calls`) — raqam havola emas (ikonkasiz).
- **Almashganda**: `keepPreviousData` + `aria-busy opacity-60`, skeleton qaytmaydi. Eksport tanlovni oladi, faylda «Voronka: <nom>» yoki «Voronka: Barcha voronkalar» qatori.
- **Telefon**: davr `SegmentedControl` alohida qatorda; ostida tanlovlar `grid grid-cols-2 gap-2 w-full`, toq oxirgisi `col-span-2`, balandlik 44px; bitta bo'lsa to'liq kenglik. Tanlovlar varaqqa yashirilmaydi — nima tanlangani ko'rinib tursin.

**Uchrashuvlar.** Kun ko'rinishi: soat o'qi 08:00–20:00, har ofis menejeriga ustun; karta status rangida yumshoq fon, sudrab ko'chiriladi; band soat — `bg-danger/12`, tashlash rad etiladi. Ko'rinish almashtirgich — `SegmentedControl`. Telefonda bitta menejer, ro'yxat.

**Shaxmatka.** Qavat × kvartira katagi. Ranglar (TZ): bo'sh `bg-success text-on-stage`, bron `bg-warning text-on-stage`, sotilgan `bg-danger-solid text-white`, sotuvda emas `bg-neutral text-text`; holat `aria-label` va afsonada ham. Bosilganda o'ngda yon panel (planirovka, narx, m², "Bron qilish"); telefonda pastdan varaq.

**Ro'yxat sahifalari** (Mijozlar, Shartnomalar, To'lovlar, Qo'ng'iroqlar): `page-container` + `PageHeader` + `DataTable` + `SearchInput` + `Pagination`; holat filtri `SegmentedControl`.

**Hisobotlar (ROP).** Ish stoli uslubi: davr `SegmentedControl`, voronka/xodim/loyiha `SelectField` (≥640px `w-auto`; yuqorida «Voronka tanlovi»), davr matni `text-xs text-muted`. Tablar `variant="line"`. Ko'rsatkichlar — `StatGrid` (bitta `Card`, `gap-px`, §5 KPI qatori); pul — `text-lg font-semibold`. Jadval — `DataTable` qoidalari, sarlavha yengil (`text-xs font-medium text-muted`, uppercase emas); lidlar soni — `Link text-primary-text`. Keng jadval — `overflow-x-auto tabIndex={0} role="region" aria-label`, birinchi ustun `sticky`. Filtr almashganda `keepPreviousData` + `aria-busy opacity-60`. Bo'sh tab — bitta `Empty`. Ogohlantirish matni `text-warning-text`. Eksport — `outline`, jarayonda `Spinner`.

**Sozlamalar.** `PageHeader` (tavsif bilan). ≥1024px — chapda guruhli navigatsiya (`nav aria-label`, 13rem): **Sotuv jarayoni · Jamoa · Tizim**, guruh nomi `text-xs font-medium text-muted`, faol band nav bandi kabi; o'ngda bo'lim nomi `text-base font-semibold`. <1024px — `TabsList variant="line"`. Bo'lim kontenti `max-w-3xl space-y-4` (ma'lumotnoma ustuni bo'lsa kengroq).
- **Guruh kartasi** (ro'yxat) — `pages/settings/common.tsx` dagi `GroupCard` (sarlavhada qo'shimcha boshqaruv — ixtiyoriy `actions`, masalan holat filtri) va `RowActions`; sahifada qayta yozilmaydi. `Card overflow-hidden`; sarlavha qatori `border-b border-line px-4 py-2.5` — nom (`h3 text-sm font-medium`) + izoh (`text-xs text-muted`), o'ngda soni (`text-xs text-muted tabular-nums`, 0 bo'lsa yo'q) va «+» (`ghost icon-sm`, `aria-label`). Ichida `ul divide-y divide-line-soft`; qator `group px-4 py-3 hover:bg-panel-2/40`, nofaol yozuv `opacity-60` + `neutral` Badge. Qatorning asosiy qismi — `button` (butun nom/izoh maydoni) → o'ng panel tahriri. Qator amallari (`RowActions`: tahrirlash, o'chirish `hover:bg-danger/12 hover:text-danger-text`) `lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100`, telefonda doim ko'rinadi; o'chirish — `useConfirm()`. Yuklanish — kartada `Skeleton`, xato — kartada `ErrorBox` + qayta urinish, bo'sh — `Empty` (§5).
- **Tahrir paneli** — `Sheet` (o'ngda, `sm:max-w-md`, `bg-elevated`): `SheetHeader` (nom yoki «Yangi …» + `SheetDescription` — holat/oxirgi faollik), tanasi `overflow-y-auto` ichida `FormSection` bo'limlari (`border-b border-line-soft px-5 py-4`: label `text-sm font-medium` + izoh `text-xs text-muted` + maydon), oxirida «Faol» qatori (nom + izoh chapda, `Switch` o'ngda), xato — tanada `ErrorBox`. `SheetFooter`: «Bekor» (`ghost`) chapda, asosiy tugma («Saqlash»/«Qo'shish»/«Ulash») `ml-auto` o'ngda. Xavfli ichki amal (token yangilash) — `ghost sm` + `useConfirm()`.
- **Sozlama qatori** (Umumiy bo'lim `Row`): guruh sarlavhasi kartadan **tashqarida** (`h3 px-1 text-xs font-medium text-muted`), qatorlar bitta `Card divide-y divide-line-soft` ichida. Qator `px-4 py-3.5`: chapda nom (`label text-sm font-medium`) + izoh (`text-xs text-muted`), o'ngda boshqaruv (`shrink-0`). Ixcham boshqaruv (Switch, birlikli son, vaqt) telefonda ham bir qatorda (`inline`); keng boshqaruv (hafta kunlari, vaqt oralig'i) <640px da pastga, to'liq kenglikda tushadi. Saqlash — §5 «Saqlash paneli».
- **Ma'lumotnoma ro'yxati** (shablon belgilari): `Card` — sarlavha + son, izoh, ichida qidiruv (`Input h-8` + `Search` ikonka); band — `button` (nom `text-sm` + kalit `font-mono text-xs text-primary-text`), bosilsa nusxa (§5 «Nusxa olish», `Copy` ikonka hover/fokusda), topilmasa «Topilmadi». `xl` da yon ustun (300px) `sticky top-6`, balandligi ekranga sig'adi; undan kichikda ro'yxat ostida `max-h-80`.
- Noma'lum/yaroqsiz qiymat ogohlantirishi (masalan faylda tizim bilmaydigan belgi) — qator ichida `text-xs text-warning-text` satri, nima bo'lishi bilan («shartnomada bo'sh qoladi»).

**Kirish (Login).** Markazda: brend (logotip plitkasi + nom) kartadan **tepada**, ostida `Card` forma (`max-w-sm p-6`). Parol maydonida ko'rsatish/yashirish ikonka-tugmasi (`Eye/EyeOff`, `aria-label`, `aria-pressed`). Xato — `ErrorBox`.

## 8. Accessibility

- Kontrast: matn ≥4.5:1, katta matn/ikonka/chegara ≥3:1 — §1 da hisoblangan; yangi rang qo'shilsa hisoblanadi.
- **Kontrast yo'riqnomasi (15.12.2026):**
  - `faint` kichik matnda faqat `panel` ustida (4.6); `panel-2`, `bg`, `chrome` ustidagi o'qiladigan matn — `muted` (`faint` u yerda 4.1–4.3). Placeholder va bezak ikonka `faint` qolishi mumkin.
  - Forma maydonlari `panel-2` ustiga qo'yilmaydi — u yerda `input-line` chegarasi 2.7–2.8:1 ga tushadi; maydon `panel` sirtida turadi.
- Fokus: §5. Ikonka-tugmada `aria-label` (title yetmaydi). Son belgilari ma'nosi bilan `aria-label` da.
- **Teginish (telefon, <768px):** `[data-slot="button"]` ≥44×44; `button`, `[role=tab]`, `select`, `input[type=date]` `min-height: 44px`. **`[role=checkbox]` va `[role=switch]` bu qoidadan chiqarilgan** (Radix checkbox 16px kvadrat cho'zilib ketardi) — ularning teginish maydoni o'rovchi `<label>` orqali beriladi: label `h-11` (44px) `flex items-center gap-2`. Elementlar orasi ≥8px.
- Rang yolg'iz ma'no bermaydi: vazifa nuqtasi + matn/`aria-label`; shaxmatka rang + afsona; etap nuqta + nom; menyu belgisi rang + son + `aria-label`.
- Forma: `<Label htmlFor>`, xato `FieldError`, majburiy `*` + `aria-required`.
- Oyna: faqat `Dialog`/`AlertDialog`; har birida `DialogTitle`.
- Sarlavha tartibi: sahifada bitta `h1` (`PageHeader`), keyin `h2`; daraja sakramaydi.
- Klaviatura: kanbanda `KeyboardSensor` yoki "Etap" menyusi; global qidiruv `/`, `Ctrl/⌘+K`; jadval amallari `focus-within` da.
- `prefers-reduced-motion` — animatsiya va o'tishlar o'chadi (`index.css`).
- Telefonda kiritish maydoni 16px (`Select` trigger ham — `max-md:text-sm` bilan kichraytirilmaydi); matn 12px dan kichik emas (istisno: §7 tezkor bo'limlar yorlig'i 10px — nom `aria-label` da ham bor).
- Til: matnlar bitta lug'atda (`src/i18n/uz.ts`), `<html lang>`.

## 9. Format (15.12.2026, buyurtmachi qarori)

Hamma format faqat `src/lib/format.ts` dan; sahifada `toLocaleString`, `toFixed`, qo'lda `split('T')` yozilmaydi. Xom ISO sana ekranda ko'rinmaydi. Oy qisqartmalari lug'atda.

| Tur | Ko'rinish | Izoh |
|---|---|---|
| Pul (so'm) | `1 500 000 so'm` | guruh ajratgich `U+00A0`, kasr yo'q |
| Pul (dollar) | `$12 500` | valyutalar qo'shilmaydi, har biri alohida |
| Bo'sh qiymat | `—` | 0 emas, bo'sh qator emas |
| Sana | `15 dek 2026`; joriy yilda `15 dek` | yan, fev, mar, apr, may, iyn, iyl, avg, sen, okt, noy, dek |
| Sana + vaqt | `Bugun, 15:00` · `Kecha, 15:00` · `15 dek, 15:00` | 24 soatlik |
| Davr | `1–31 dek 2026`; `25 noy – 5 dek 2026`; `25 dek 2025 – 5 yan 2026` | en dash |
| Telefon | `+998 90 123 45 67` | API'da `+998901234567` |

Raqam, summa, sana katakda `tabular-nums`; `<time dateTime={iso}>` ichida formatlangan matn.

## 10. Mavsumiy bezak — qish (24.12.2026, buyurtmachi qarori)

Maqsad — CRM ichida doim sezilib turadigan qish kayfiyati: qor **butun ekranda, doimiy va aniq ko'rinadi** (24.12.2026, buyurtmachi qarori — faqat chap menyudagi siyrak qor sezilmadi). Faqat qor; ma'lumot bermaydi, hech narsa unga bog'liq emas.

- **Qachon**: 1-dekabr – fevral oxiri (brauzer sanasi, oy 12/1/2). Boshqa vaqtda qatlam ham, o'chirgich ham chiqmaydi.
- **Qatlam**: bitta umumiy `<canvas>` komponenti, kutubxonasiz; `aria-hidden`, `pointer-events-none`. Zarracha — oddiy to'la doira (parcha shakli, aylanish, blur, soya yo'q), rangi `--snow`: to'qda sovuq oq, ochda ko'k-kulrang (oq qor `#F1F2F5` ustida ko'rinmaydi). Mavzu almashganda rang qayta o'qiladi.

| | Kirish sahifasi | CRM ichida doimiy (`ambient`) | Kirgandagi qor (intro) |
|---|---|---|---|
| Joy | `fixed inset-0`, brend va karta orqasida | `fixed inset-0 z-45`, kontent ustida | `fixed inset-0 z-45`, `ambient` ustiga qo'shiladi |
| Davomiyligi | doimiy | doimiy | 8s, bir marta |
| Soni | 1 ta / 11 000 px², 30–160 | 1 ta / 22 000 px², 14–90 | 1 ta / 10 000 px², 30–180 (telefonda ≤36) |
| Diametr | 2.5–6px | 2–5px | 3–7px |
| Tushish | 25–60 px/s | 18–45 px/s | 60–130 px/s |
| Yonga tebranish | ±8–18px, 4–8s | ±8–18px, 5–9s | ±10–22px, 3–6s |
| Shaffoflik, to'q | .30–.80 | .25–.60 | .40–.90 |
| Shaffoflik, och | .35–.75 | .30–.60 | .35–.75 |
| Telefon (<768px) | bor | bor | bor |

  Kichik zarracha — sekin va xira, kattasi — tez va yorqin (chuqurlik). Qor matn ustidan o'tganda o'sha nuqtani qisqa to'sadi — ataylab qabul qilingan; `ambient` qiymatlari bundan oshirilmaydi, xalaqit bersa birinchi navbatda soni va shaffofligi kamaytiriladi.
- **Intro**: zarrachalar boshidan butun balandlikka tarqalgan. 0–0.8s paydo bo'ladi · 5.5s gacha to'liq · 5.5–8s yangisi tushmaydi, qolgani so'nadi · intro canvas'i olib tashlanadi, `ambient` davom etadi. Bosish va yozishni to'smaydi. Qachon: login'dan keyin va kuniga birinchi ochilishda (`localStorage['uycrm.winter.intro']` = sana; login uni tozalaydi). Yangi tab va qayta yuklashda takrorlanmaydi (`sessionStorage` emas — u har tabda yangi).
- **Qatlam tartibi**: `ambient` va intro kontent va voronkalar panelidan (`z-40`) yuqorida, Dialog/Sheet/menyu (`z-50`) va toast (`z-[60]`) dan pastda — ochiq oyna va menyu ustiga qor tushmaydi. Kirish sahifasida brend va `Card` — `relative`.
- **O'chirgich**: profil menyusida mavzu bandidan keyin — `DropdownMenuCheckboxItem` «Qish kayfiyati» (tanlanganda `Check`), bosilganda menyu yopilmaydi; sukut — yoqilgan, `localStorage['uycrm.winter']` = `off`. O'chirilsa hamma qor darhol yo'qoladi; yoqilsa intro bir marta qayta ko'rinadi (natija darhol sezilsin). Kirish sahifasida o'ng yuqori burchakda `Button ghost icon-sm` `Snowflake`, `aria-label="Qish kayfiyati"`, `aria-pressed` — 5 soniyadan uzoq harakatni to'xtatish yo'li har joyda bo'lsin (WCAG 2.2.2).
- **Harakatni kamaytirish**: `prefers-reduced-motion: reduce` da canvas umuman yaratilmaydi, o'chirgich ham ko'rinmaydi. `index.css` dagi qoida canvas'ga ta'sir qilmaydi — JS'da `matchMedia` bilan tekshiriladi va o'zgarishi tinglanadi.
- **Unumdorlik**: `requestAnimationFrame`, ~30 fps; kadr farqi ko'pi bilan 50ms deb olinadi (qaytganda sakramasin); `document.hidden` da to'xtaydi, intro vaqti ham; DPR ko'pi bilan 2; o'lcham `ResizeObserver` bilan. Kadrda React state yangilanmaydi.
- **Boshqa bezak yo'q**: logotip yonidagi parcha, archa, chiroq, qor uyumi, mavsumiy rang, tovush, tabrik matni qo'shilmaydi. Qor sahifaga qarab ajratilmaydi: kanban, jadval, forma va diagrammalar ustida ham yog'adi; kimga xalaqit bersa — profil menyusidagi «Qish kayfiyati» bilan o'chiradi.
