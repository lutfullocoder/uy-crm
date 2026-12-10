# Uy CRM — dizayn tizimi

Manba (ustunlik tartibida): **buyurtmachi qarorlari** (sana bilan belgilangan) → TZ 11–13-bo'limlar → `ui-ux-pro-max` qoidalari.
**10.12.2026, buyurtmachi qarori:** frontend shadcn/ui uslubiga o'tkazildi — neytral rux (zinc) palitra, shadcn komponentlari va burchaklari. Bu TZ 11'dagi fon/panel/matn qiymatlaridan (`#111C28`, `#1A2836`, `#E8EEF4`) va 8px burchakdan ustun turadi. TZ'dan saqlanadi: to'q rejim sukut, och rejim bor; holat ranglari (yashil/sariq/qizil/kulrang) ma'nosi; etap belgisi `#FFC861`; lid kartochkasi rejimga bo'ysunadi (10.12.2026, buyurtmachi: och rejimda ham och); Inter, 14/18/32px; Lucide; 8px karrali oraliq.
Bezak yo'q: gradient yo'q, soya faqat §3 dagi joylarda. Logotip, rang va ikonkalar o'zimizniki — boshqa CRM'dan hech narsa ko'chirilmaydi.

## 1. Rang tokenlari (10.12.2026, buyurtmachi qarori — shadcn/zinc)

Kodda faqat token nomi (`bg-panel`, `text-muted`), xom hex, `zinc-*`/`slate-*` emas. Kontrast WCAG 2.x formulasi bilan hisoblangan.
`*` — 10.12.2026 tekshiruvida o'zgartirilgan qiymat (kodga kiritilgan).

| Token | To'q (sukut) | Och | `.lead-scope` | Qayerda / kontrast |
|---|---|---|---|---|
| `bg` | `#0A0A0B` | `#FAFAFA` | `#0F0F11` | sahifa foni (kartochkada = lenta foni) |
| `panel` | `#151517` | `#FFFFFF` | `#18181B` | menyu, karta, oyna, popover (kartochkada = maydonlar foni) |
| `panel-2` | `#222225` | `#F4F4F5` | `#232327` | hover, tanlangan qator, TabsList, secondary |
| `line` | `#2A2A2E` | `#E4E4E7` | `#2E2E33` | karta/jadval chegarasi, ajratuvchi (bezak; 3:1 talab qilinmaydi) |
| `input`* | `#71717A` | `#8A8A93` | `#71717A` | **forma maydoni, select, checkbox chegarasi** — fonda ≥3:1 (to'q 3.8–4.1, och 3.3–3.4). `line` bilan bir xil bo'lmasin (1.3:1) |
| `text` | `#FAFAFA` | `#09090B` | `#FAFAFA` | asosiy matn (≥15:1) |
| `muted` | `#A1A1AA` | `#63636B` | `#A1A1AA` | ikkinchi darajali matn. To'q: bg 7.7, panel 7.1, panel-2 6.2. Och: bg 5.7, panel 6.0, panel-2 5.4 |
| `faint` | `#8E8E96` | `#63636B` | `#A1A1AA` | placeholder, vaqt. To'q: panel 5.6, panel-2 4.9; **`bg-line` ustida 4.4 — ishlatilmaydi** |
| `primary` | `#2671D9` | `#2671D9` | — | asosiy tugma foni (oq matn 4.7:1). **Matn rangi emas** (to'q panelda 3.9:1) |
| `primary-hover` | `#1D5FBF` | `#1D5FBF` | — | primary hover/pressed (oq 6.1:1). `bg-primary/90` emas — ochda oq bilan 4.0:1 |
| `primary-text` | `#5B9BF5` | `#1D5FBF`* | `#5B9BF5` | havola, faol menyu/tab matni, `ring`. Och: eski `#1E6FD9` `bg-primary/15` da 3.98, panel-2 da 4.41 edi; yangi 4.8–5.6 |
| `success` | `#27AE60` | `#27AE60` | `#27AE60` | fon/chiziq/nuqta; ustidagi matn `#111C28` (6.0) |
| `success-text` | `#4CC27F` | `#1B7A43` | `#4CC27F` | yashil matn (och panel-2 da 4.9) |
| `warning` | `#F2B233` | `#F2B233` | `#F2B233` | fon/chiziq; ustidagi matn `#111C28` |
| `warning-text` | `#F2B233` | `#8A6100` | `#F2B233` | sariq matn (`text-warning` ochda 1.8 — taqiq) |
| `danger` | `#E5484D` | `#C9353A` | `#E5484D` | chiziq, nuqta, chegara, `bg-danger/15` |
| `danger-solid` | `#D93A40` | `#C9353A` | `#D93A40` | oq matnli qizil fon (4.5 / 5.2); = shadcn `--destructive` |
| `danger-hover`* | `#B02E33` | `#B02E33` | `#B02E33` | xavfli tugma hover (oq 6.4). `bg-danger-solid/90` emas — ochda 4.48 |
| `danger-text` | `#FF6B6F` | `#B42D32`* | `#FF6B6F` | qizil **matn**. Och: eski `#C9353A` `bg-danger/15` da 4.15 edi; yangi 5.0. `text-destructive`/`text-danger-solid` matnda ishlatilmaydi (to'q popoverda 4.0) |
| `neutral` | `#52525B` | `#A1A1AA` | `#52525B` | sotuvda emas, keyingi vazifa; ustida `text-text` (7.4 / 7.8) |
| `ring` | = `primary-text` | = `primary-text` | = `primary-text` | fokus halqasi, **to'liq shaffoflikda** (§5) |
| `overlay` | `rgb(0 0 0/.6)` | `rgb(9 9 11/.45)` | — | Dialog/AlertDialog orqa foni (`bg-overlay`, `bg-black/50` emas) |

Lid kartochkasi (to'q rejim qiymatlari; och rejimda umumiy och tokenlar, `card-head` #FFFFFF, `card-feed` #FAFAFA — 10.12.2026):

| Token | Qiymat | Qayerda |
|---|---|---|
| `card-head` | `#0D0D0F` | kartochka sarlavhasi |
| `card-field` | `#18181B` | maydonlar foni (= `.lead-scope` `panel`) |
| `card-feed` | `#0F0F11` | lenta foni (= `.lead-scope` `bg`) |
| `accent` | `#4C8BF7` | faol chiziq (joriy etap, faol tab tagi) |
| `stage` | `#FFC861` (TZ) | etap belgisi; ustida `on-stage` `#111C28` (11.2:1), hech qachon `text-text` |

Holat juftliklari: `primary`+oq; `success`/`warning`/`stage`+`#111C28`; qizil fon+oq faqat `danger-solid`; `neutral`+`text-text`. Yumshoq fon `bg-<token>/15` — ustidagi matn `*-text` tokeni (yuqoridagi qiymatlar bilan ≥4.5).
Yuzalar farqi (panel/bg 1.04–1.09:1) faqat `line` chegara + soya bilan beriladi — kartaning chegarasi olib tashlanmaydi.

## 2. Shrift

- Oila: **Inter** (`@fontsource-variable/inter`, o'z serverimizdan), zaxira PT Sans, keyin `system-ui`.
- Raqamlar: jadval, summa, dashboard — `tabular-nums`.

| Token | O'lcham / qator | Og'irlik | Qayerda |
|---|---|---|---|
| `text-xs` | 12 / 16 | 400–500 | yorliq, vaqt, badge (10–11px taqiqlanadi) |
| `text-sm` | 14 / 20 | 400–500 | **asosiy matn** (TZ), tugma, label, tab |
| `text-base` | 16 / 24 | 400 | telefonda kiritish maydoni (iOS zoom bo'lmasin) |
| `text-lg` | 18 / 26 | 600 | **sahifa sarlavhasi, DialogTitle** (TZ) |
| `text-kpi` | 32 / 36 | 600 | **dashboard raqami** (TZ) |

`text-xl`/`text-2xl` sarlavhada ishlatilmaydi.

## 3. Oraliq, burchak, soya (10.12.2026, shadcn)

- Oraliq 8px karrali: `2`(8) `4`(16) `6`(24) `8`(32). `1`(4px) ikonka-matn orasida, `1.5`(6px) faqat shadcn komponent ichida (label–maydon, menyu bandi).
- Burchak — `--radius: 0.625rem` (10px) dan:
  | Klass | px | Qayerda |
  |---|---|---|
  | `rounded-sm` | 6 | menyu bandi, kichik chip ichi |
  | `rounded-md` | 8 | **tugma, maydon, select, tab trigger, badge-kvadrat** (TZ 8px shu yerda saqlanadi) |
  | `rounded-lg` | 10 | Dialog, AlertDialog, TabsList, popover/dropdown |
  | `rounded-xl` | 14 | `card` (plitka, panel bloklari, kanban ustun sarlavhasi) |
  | `rounded-full` | — | avatar, hisoblagich, teg-chip, Badge |
  Boshqa qiymat (`rounded-2xl`, `rounded-[…]`) ishlatilmaydi.
- Soya: `shadow-xs` — tugma (primary, outline, danger) va maydon; `shadow-sm` — `card`, faol Tab (default variant); `shadow-md` — DropdownMenu/popover; `shadow-lg` — Dialog, sudralayotgan kanban karta. Boshqa joyda soya yo'q.
- Balandlik: tugma/maydon/select `h-9` (36px), kichik `h-8`; **telefonda hamma interaktiv element ≥44px** (`index.css` media-qoidasi, o'chirilmaydi). Top bar 56px; mobil pastki menyu 56px + safe-area.

## 4. Tailwind v4 ga tushirish (`src/index.css`)

Tartib: (1) bizning tokenlar `:root` (to'q), `[data-theme="light"]`, `.lead-scope`; (2) shadcn nomlari `:root, .lead-scope` da bizning tokenlarga bog'lanadi; (3) `@theme inline` ikkalasini ham Tailwind rangiga aylantiradi.

```css
@import "@fontsource-variable/inter";
@import "tailwindcss";
@import "tw-animate-css";
@custom-variant light (&:where([data-theme="light"], [data-theme="light"] *));
/* shadcn `dark:` = och rejim yoqilmagan holat YOKI lid kartochkasi ichi */
@custom-variant dark (&:where(:root:not([data-theme="light"]) *, .lead-scope, .lead-scope *));

:root { color-scheme: dark; --bg:#0a0a0b; --panel:#151517; --panel-2:#222225; --line:#2a2a2e; --input-line:#71717a;
  --text:#fafafa; --muted:#a1a1aa; --faint:#8e8e96; --primary:#2671d9; --primary-hover:#1d5fbf; --primary-text:#5b9bf5;
  --success:#27ae60; --success-text:#4cc27f; --warning:#f2b233; --warning-text:#f2b233; --danger:#e5484d;
  --danger-solid:#d93a40; --danger-hover:#b02e33; --danger-text:#ff6b6f; --neutral:#52525b; --overlay:rgb(0 0 0/.6); }
[data-theme="light"] { color-scheme: light; --bg:#fafafa; --panel:#fff; --panel-2:#f4f4f5; --line:#e4e4e7; --input-line:#8a8a93;
  --text:#09090b; --muted:#63636b; --faint:#63636b; --primary-text:#1d5fbf; --success-text:#1b7a43; --warning-text:#8a6100;
  --danger:#c9353a; --danger-solid:#c9353a; --danger-text:#b42d32; --neutral:#a1a1aa; --overlay:rgb(9 9 11/.45); }
.lead-scope { color-scheme: dark; --bg:#0f0f11; --panel:#18181b; --panel-2:#232327; --line:#2e2e33; --input-line:#71717a;
  --text:#fafafa; --muted:#a1a1aa; --faint:#a1a1aa; --primary-text:#5b9bf5; /* holat ranglari — to'q qiymatlar */ }

:root, .lead-scope {            /* shadcn nomlari → bizning tokenlar */
  --background:var(--bg); --foreground:var(--text); --card:var(--panel); --card-foreground:var(--text);
  --popover:var(--panel); --popover-foreground:var(--text); --primary-foreground:#fff;
  --secondary:var(--panel-2); --secondary-foreground:var(--text); --muted-foreground:var(--muted);
  --destructive:var(--danger-solid); --border:var(--line); --input:var(--input-line); --ring:var(--primary-text);
  --radius:0.625rem;
}
@theme inline { /* --color-<token>: var(--<token>) har ikki nom to'plami uchun; qo'shimcha: */
  --color-card-head:#0d0d0f; --color-card-field:#18181b; --color-card-feed:#0f0f11;
  --color-accent:#4c8bf7; --color-stage:#ffc861; --color-on-stage:#111c28;
  --font-sans:"Inter Variable","Inter","PT Sans",ui-sans-serif,system-ui,sans-serif;
  --text-kpi:2rem; --text-kpi--line-height:2.25rem;
  --radius-sm:calc(var(--radius) - 4px); --radius-md:calc(var(--radius) - 2px);
  --radius-lg:var(--radius); --radius-xl:calc(var(--radius) + 4px);
}
```

Qoidalar:
- Rejim `<html data-theme>` da, `localStorage` ga yoziladi; sukut — to'q. Almashtirgich foydalanuvchi blokida (Sun/Moon, `aria-label`).
- `@theme` ga yangi rang faqat token sifatida qo'shiladi; shadcn komponent fayllarida `bg-accent`, `text-accent-foreground` kabi bizda **boshqa ma'noli** nomlar ishlatilmaydi (`accent` = kartochka faol chizig'i) — hover uchun `bg-panel-2 text-text`.
- `.lead-scope` ichidan Portal orqali chiqadigan **DropdownMenuContent / Popover / Tooltip** ga `className="lead-scope"` beriladi — aks holda ochiq rejimda to'q kartochka ustida oq menyu chiqadi. Dialog/AlertDialog global rejimga bo'ysunadi (overlay bilan alohida qatlam).
- shadcn komponentlari (`@/components/ui/*`) faqat shu tokenlardan quriladi (§5); utility klass yo'q.

## 5. Komponentlar va holatlar (10.12.2026, shadcn/ui)

**Qaysi biri ishlatiladi:**
- **Yangi kodda** quyidagilar faqat `@/components/ui/*` dan: `Dialog` (forma, ma'lumot oynasi; eski `Modal` — Dialog ustidagi o'ram, ishlatsa bo'ladi), `AlertDialog` (o'chirish/bekor qilish tasdig'i — faqat `useConfirm()` orqali, to'g'ridan-to'g'ri emas), `DropdownMenu` ("…" menyu, raqam/variant tanlash), `Tabs` (bo'lim/filtr/ko'rinish almashtirgich), `Tooltip`, `Checkbox`, `Switch`, `Select` (qidiruvsiz ro'yxat). O'z-o'zidan yozilgan oyna, menyu, tab (`role="tab"` qo'lda) — taqiq: fokus tuzog'i, Esc, klaviatura Radix'da tayyor.
- **Tugma** — faqat shadcn `Button` (`@/components/ui/button`): `variant` = `default` (asosiy), `outline`, `ghost` (ikonka, ikkinchi darajali), `destructive`, `secondary` (faol segment/menyu bandi). Havola yoki `<label>` tugma ko'rinishida bo'lsa — `buttonVariants({ variant })` + `data-slot="button"` (telefonda ≥44px qoidasi shu atributga bog'langan). Segment almashtirgich: faol `default`, qolgani `ghost`. `btn-*` klasslari olib tashlandi (10.12.2026). **Maydon, karta, yorliq** — `Input`, `Textarea`, `NativeSelect` (brauzerning `<select>` i, Input ko'rinishida), `Card` (faqat ramka/fon/soya, padding chaqiruvchida; `asChild` bilan `form`/`section`/`Link`), `Label` (forma yorlig'i; `htmlFor` majburiy, matn sarlavhasi uchun `asChild` + `span`). `input`, `card`, `label` utility klasslari olib tashlandi (10.12.2026).
- Variantlar cheklovi: `Button variant="link"` va `Badge variant="link"` → matn `text-primary-text` (`text-primary` emas). `variant="secondary"` faqat neytral kichik amal uchun. Tabs: sahifa bo'limlari (Sozlamalar, Hisobotlar) — `TabsList variant="line"`; ixcham filtr/ko'rinish (Lenta, Kanban/Ro'yxat, Vazifalar telefonda) — default (segment).

**Fokus (hamma komponent):** `focus-visible:ring-[3px] focus-visible:ring-ring` **+** chegarali elementda `focus-visible:border-ring`. `ring-ring/50` yolg'iz ishlatilmaydi — fonga nisbatan 2.5:1 (to'q) va 2.05:1 (och), talab ≥3:1; to'liq `ring` 7.0 / 4.8. Menyu bandida fokus = `bg-panel-2` foni (Radix `focus:`), halqa emas. `outline-none` faqat ring bilan birga.

| Komponent | default | hover | pressed/faol | disabled | error | loading |
|---|---|---|---|---|---|---|
| Tugma primary | `bg-primary text-white shadow-xs h-9 rounded-md font-medium` | `bg-primary-hover` | `bg-primary-hover` | `opacity-50 pointer-events-none` | — | `Spinner` + matn, `disabled`, `aria-busy`, kenglik o'zgarmaydi |
| Tugma outline | `border-line bg-bg` (to'q: `bg-line/30`) `text-text shadow-xs` | `bg-panel-2` | shu | shu | — | shu |
| Tugma ghost/ikonka | `text-muted`; ikonka-tugma `size-9`, **`aria-label` majburiy** | `bg-panel-2 text-text` | shu | shu | — | shu |
| Xavfli tugma | `bg-danger-solid text-white` (to'q: `/60` — oq 8.4) | `bg-danger-hover` | shu | shu | — | shu |
| Maydon (Input/Textarea/Select) | `h-9 border-input bg-transparent` (to'q: `bg-line/30`) `shadow-xs`, placeholder `text-faint` | — | fokus: `border-ring ring-[3px] ring-ring` | `opacity-50 cursor-not-allowed` | `aria-invalid` → `border-danger ring-danger/20` + ostida `text-xs text-danger-text`, `aria-describedby` | o'ngda spinner |
| Label | `text-sm font-medium text-text`, `htmlFor` | — | — | `peer-disabled:opacity-50` | — | — |
| Karta | `card` = `rounded-xl border-line bg-panel shadow-sm` | bosiladigan bo'lsa `border-primary/50` | — | — | — | `Skeleton` (`bg-panel-2 animate-pulse`) |
| Chip/teg | `bg-panel-2 text-text rounded-full h-7 px-3` | `bg-line` | faol: `bg-primary/15 text-primary-text border-primary` | — | — | — |
| Dialog | `DialogContent`: `bg-panel` (`bg-background` emas), `rounded-lg border shadow-lg`, overlay `bg-overlay`; sarlavha `DialogTitle` 18px; X tugma `aria-label`/`sr-only` "Yopish" | — | ochilganda birinchi maydonga fokus, Esc — eng ustidagisi, fokus qaytadi | — | tepada `ErrorBox` | yuborish tugmasida spinner |
| AlertDialog | sarlavha savol shaklida ("Lid #1 o'chirilsinmi?"), `Description` — nima o'chadi, qaytadimi; tartib: `Bekor` (chapda, birinchi fokus) · amal (o'ngda, xavfli bo'lsa `destructive`) | — | Esc = Bekor; overlay bosilganda yopilmaydi | — | — | amal tugmasida spinner, oyna yopilmaydi |
| DropdownMenu | `bg-popover rounded-lg shadow-md`, band `h-8 rounded-sm` (telefonda 44px) | fokus `bg-panel-2` | — | `opacity-50` | xavfli band: `text-danger-text`, fokus `bg-danger/15` (`text-destructive` emas) | — |
| Tabs | default: list `bg-panel-2 rounded-lg`, faol `bg-panel shadow-sm text-text`, nofaol `text-muted`; line: faol tagi 2px `text-text`/`after:bg-foreground` | `text-text` | — | `opacity-50` | — | — |

- **Bo'sh holat**: ikonka (24px, `text-faint`) + nima bo'lgani + **nima qilish kerak** + tugma ("Bugun vazifa yo'q. Lidlarga o'ting" [Lidlar]).
- **Xato bloki**: `bg-danger/15 border-danger/40 text-danger-text` + "Qayta urinish".
- **Toast**: pastda o'rtada, `bg-panel border-line shadow-md`, `role="status"`, 5s; xato `role="alert"`.
- **Tasdiq**: o'chirish/bekor qilish — `useConfirm()` (AlertDialog), `window.confirm` emas.
- **Yuklanish**: skeleton (karta/ustun shaklida), 300ms dan qisqa bo'lsa ko'rinmaydi; butun ekranli spinner emas.

## 6. Ekran skeleti

- **Chap menyu (≥768px)**: kengligi 224px (`w-56`), `bg-panel border-r border-line`. Tartib (TZ, o'zgarmas):
  Ish stoli · Lidlar · Uchrashuvlar · Vazifalar · Mijozlar · Shaxmatka · Hisobotlar · Chat · Sozlamalar.
  Qo'shimcha bo'limlar (Shartnomalar, To'lovlar) — Shaxmatka va Hisobotlar orasida yoki Hisobotlar ichida; TZ tartibini buzmaydi.
  Har band: Lucide ikonka 20px + nom; faol: `bg-primary/15 text-primary-text` + chapda 3px `accent` chiziq; yangi son — `bg-danger-solid text-white text-xs rounded-full min-w-5` o'ngda.
  Rolga ruxsat yo'q band umuman ko'rsatilmaydi.
  **Yig'iladigan (10.12.2026, buyurtmachi):** logotip yonida `PanelLeftClose/PanelLeftOpen` tugmasi (avval qo'ng'iroqcha turgan joy); yig'ilganda 64px (`w-16`), faqat ikonka, nom `sr-only` + `title`, son belgisi ikonka burchagida. Holat `localStorage['uycrm.sidebar']` da saqlanadi; kenglik `--sidebar-w` CSS o'zgaruvchisida (pastdan qotirilgan panellar shundan `left` oladi).
- **Ilova top bari (≥768px, 10.12.2026)**: `h-14 bg-panel border-b border-line`, o'ngda faqat qo'ng'iroqcha (`NotificationBell`) va mavzu tugmasi. Keyin qo'shiladiganlar (global qidiruv, profil) shu yerga.
- **Sahifa top bari (56px)**: chapda bo'lim/voronka nomi (18px) · kanban/ro'yxat almashtirgich · qidiruv (min 240px) · filtr tugmasi (faol son bilan) · jami son va summa (`text-muted tabular-nums`) · o'ngda `+ Qo'shish` (primary). Qo'ng'iroqcha va profil — eng o'ngda.
- **Telefon (<768px)**: pastki menyu 56px + `env(safe-area-inset-bottom)`, ko'pi bilan 5 band (Ish stoli, Lidlar, Vazifalar, Uchrashuvlar, "Yana" → qolganlari pastdan ochiladigan ro'yxatda). Yorliq 12px, teginish maydoni ≥44px. Yangi son belgisi ikonkada.
  Top bar 48px: sarlavha + qidiruv ikonkasi + `+`.

## 7. Ekranlar bo'yicha qoidalar

- **Kartochkadagi inline maydon** (`CustomFieldInput inline`, `QuickInfo`): bo'sh bo'lsa ham ko'rinadi — `h-8 border border-line bg-panel-2/50`, hover `border-input`, fokusda `border-ring` + ring. Chegarasiz «ko'rinmas» input taqiq (10.12.2026, buyurtmachi).

**Kanban.** Ustun 280px, `bg-bg`. Sarlavha: tepada 4px etap rangi chizig'i, nom (14px 600), son (`stage` badge), summa (`text-muted text-xs`, har doim ko'rinadi, 0 bo'lsa "0"). Karta: ism (600), summa, teglar (ko'pi bilan 3 chip + "+N"), vazifa holati — chap chetda 3px rang chizig'i: qizil=muddati o'tgan, yashil=bugun, kulrang=keyingi, sariq=vazifa yo'q. Sudrashda karta `shadow-lg rotate-1`, nishon ustun `ring-2 ring-primary`. Majburiy maydonli etapga tashlansa — kichik oyna, to'ldirilmaguncha "O'tkazish" o'chiq, bekor qilinsa karta joyiga qaytadi. Telefonda ustunlar yonga suriladi (`snap-x snap-mandatory`, ustun 85vw), sudrash o'rniga kartadagi "Etap" menyusi ham bor.
- **amoCRM tartibi (10.12.2026):** yopiq etaplar (sotib oldi / olmadi) ustun emas — oxirida «Yopilganlar» kichik ro'yxati (rang nuqtasi, nom, son; bosilsa ro'yxat shu etap bilan). Karta sudralganda ekran pastida yopiq etaplar zonasi chiqadi (shtrixli chegara: `won` — `success`, qolgani — `danger`; ustiga kelganda fon `/20`). Ustun sarlavhasida «+» (tez qo'shish): ustun tepasida ism, telefon (ofis menejerida manba) va «Qo'shish» — forma yopilmaydi, ketma-ket kiritish mumkin; raqam bazada bo'lsa sariq xabar va «Ochish». Sarlavha qatorida ROP uchun «Eksport» (`outline`, jarayonda `Spinner`) — joriy filtr bo'yicha Excel.

**Lid kartochkasi (amoCRM tuzilishi, 10.12.2026, buyurtmachi qarori).** Chap menyu joyida qoladi; kartochka qolgan butun ekranni egallaydi (`h-full`), ikki qism alohida aylanadi.
- **Chap panel** (`md:w-[400px] xl:w-[440px]`, `card-head`, o'ngda `border-line`):
  - Sarlavha (buyurtmachi namunasi, 10.12.2026): orqaga; `h1 text-xl font-bold` ikki qator — ism, ostida telefon; «⋯» menyusi: Vazifa qo'yish, Dublikat topish; ROP — Boshqa lidni birlashtirish, Lidni o'chirish. Ostida «#ID» (`text-muted`) va teglar (`TagEditor compact`).
  - Etap: ramkasiz tugma — ustida voronka nomi (`text-sm text-muted`), ostida etap nomi `text-lg font-bold` + «(N kun)» `text-muted` + ▾ → `DropdownMenu` (har etap rang nuqtasi bilan, joriysi ✓). Yopilgan lidni faqat ROP qayta ochadi. Ostida jarayon chizig'i: ochiq etaplar soniga teng `h-1` bo'laklar, joriygacha etap rangida.
  - Tablar (`TabsList variant="line"`, `text-sm`): Asosiy | Fayllar | Ofis N/M (maydon bo'lsa) va o'ngda «⋯» (Kontakt: ism va raqamlar; Statistika). Boshqa tab yo'q.
  - «Asosiy»: tepada Mas'ul, Manba, Summa; chiziqdan keyin operator kartochkasi maydonlari guruhlar bo'yicha — guruh sarlavhasi `text-xs font-semibold uppercase tracking-wide text-primary-text`, guruhlar orasida `divide-line`. Boshqa tizim maydonlari (holat, sifat, sanalar…) kartada ko'rsatilmaydi.
  - Maydon qatori: `grid-cols-[2fr_3fr]`, chapda nom `text-sm text-muted`, o'ngda qiymat. Tahrirlanadigan qiymat doim kiritish elementi, lekin `INLINE` ko'rinishda — chegara yo'q, ustiga borganda `border-line`, fokusda `border-ring bg-panel-2`. Biror qiymat o'zgarsa panel pastida qotirilgan «Saqlash | Bekor qilish» chiqadi (`sticky bottom-0`); 409 ogohlantirishi shu yerda.
- **O'ng qism** (`card-feed`): tepada tezkor bo'limlar qatori (`Button size=sm ghost`: Skript, Qo'ng'iroq, Uchrashuv, Kvartira, To'lov — o'ngdan 360px panel; `xl` dan kichikda faqat ikonka + `aria-label`) va o'ngda «Qo'ng'iroq» (`default`). Ostida lenta filtri, keyin lenta, eng pastda yozish paneli.
  - Lenta xronologik: eskilari tepada, yangilari pastda; kunlar orasida ajratgich («Bugun», «Kecha», «12-dekabr»). Ochilganda va yangi yozuv kelganda (pastga yaqin bo'lsa) oxiriga tushadi; tepaga aylantirganda oldingi 50 ta yuklanadi, ko'rinib turgan joy siljimaydi. Mahkamlangan izohlar lenta tepasida yig'iladigan sariq qatorda.
  - Lenta oxirida «Rejadagi vazifalar» (ochiq vazifalar); bo'sh bo'lsa sariq qator «Ochiq vazifa yo'q» + «Vazifa qo'yish».
  - Yozish paneli lenta ostida qotirilgan (`border-t card-head`): Izoh | Vazifa, matn maydoni, bitta qatorda fayl, ovoz, mahkamlash va o'ngda «Yozish».
- Vazifa doirasi (24px, teginish 44px) bosilsa — natija bilan bajarildi; muddati o'tgani `danger-text`.
- Telefonda (<768px): sarlavha va etap tanlagich tepada; ostida «Ma'lumotlar» | «Faoliyat». «Faoliyat»da teg va jarayon chizig'i yashiriladi (lentaga joy), yozish paneli pastda; «Ma'lumotlar»da «Qo'ng'iroq» tugmasi ekran pastida qotirilgan. Fayl/ovoz/mahkamlash — faqat ikonka + `aria-label`.

**Filtr paneli.** Filtr tugmasi bosilganda top bar ostida keng panel (to'liq kenglik, max 480px balandlik, ichida scroll), 3 ustun: chap 220px — tayyor filtrlar (Mening lidlarim, Vazifasiz, Muddati o'tgan, Bugun yaratilgan…, saqlanganlar); o'rta — maydonlar 2–3 ustunli grid; o'ng 240px — teglar ro'yxati, har birida son (`text-muted tabular-nums`). Pastda "Tozalash" (ghost) va "Qo'llash" (primary). Telefonda — pastdan to'liq ekranli varaq, ustunlar ustma-ust.

**Vazifalar.** Uch ustun yonma-yon (≥1024px): Muddati o'tgan (ustun chizig'i `danger`), Bugun (`success`), Keyingi (`neutral`); sarlavhada son. Bajarilganlar — alohida filtr. Har vazifada doira-checkbox (bir bosish → natija maydoni), lid nomi havola, vaqt. Telefonda 3 tab (rangli nuqta + son).

**Ish stoli (dashboard).** Yuqorida: davr (Bugun/Kecha/Hafta/Oy/Davr) segmenti + xodim tanlash. Plitka: `card p-4`, yorliq 14px `muted`, raqam `text-kpi tabular-nums`, ostida izoh 12px; butun plitka bosiladigan havola (lidlar ro'yxati filtr bilan), hover `border-primary/50`. Grid 4 ustun (≥1280), 2 (telefon). Plitkalarni sudrab tartiblash va yashirish (holati `localStorage`/profilda). Diagrammalar: ustunli — `primary`, reja bajarilishi — `success`, ox va yorliq `muted`; diagramma rangi ma'noni yolg'iz tashimaydi (raqam yonida).

**Uchrashuvlar (kalendar).** Kun ko'rinishi: chapda soat o'qi (08:00–20:00, 1 soat = 64px), har ofis menejeriga ustun (min 200px). Uchrashuv kartasi `bg-primary/20 border-l-4 border-primary`, sudrab boshqa soat/ustunga; band soat ustida nishon `bg-danger/15` va tashlash rad etiladi. Bo'sh soat bosilsa — yangi uchrashuv. Hafta ko'rinishi — 7 ustun. Telefonda bitta menejer, kun ro'yxati.

**Shaxmatka.** Satr = qavat (yuqoridan pastga kamayadi), katak 80×56 (kompakt 56×44), podyezd orasida 16px. Ranglar (TZ): bo'sh `success` (matn `#111C28`), bron `warning` (matn `#111C28`), sotilgan `danger-solid` (oq, 600), sotuvda emas `neutral` (matn `text-text`). Rang bilan birga holat `aria-label`da va afsonada. Bosilganda o'ngdan 400px yon panel: planirovka rasmi, narx, m², 12/24/36 oylik hisob, "Bron qilish". Filtrga mos kelmagan katak `opacity-30`. Telefonda grid yonga suriladi, panel pastdan varaq.

**Hisobotlar (ROP, 09.12.2026).** Ish stoli uslubining davomi — yangi komponent emas.
- Filtr qatori Ish stoli bilan bir xil: davr segmenti tugmalari `Button` (h-9, faol `default`, qolgani `ghost`), xodim/loyiha `NativeSelect className="w-auto"`, oxirida hisoblangan davr matni (`text-xs text-muted tabular-nums`, "01.12.2026 — 31.12.2026"). Davrga bog'liq bo'lmagan tab (Prognoz) — segment o'rniga `text-xs text-muted` "Hozirgi holat".
- Tablar Sozlamalar bilan bir xil: `Tabs` + `TabsList variant="line"` (§5); rol, `aria-controls`, ←/→/Home/End Radix'da tayyor — qo'lda qo'shilmaydi. Telefonda faol tab `scrollIntoView({inline:'nearest'})`.
- Ko'rsatkich plitkasi (`Stat`): `card p-4`, yorliq `text-sm text-muted`, bitta son — `text-kpi font-semibold tabular-nums` (Ish stoli `Tile` bilan bir xil); pul (1–2 valyuta, har biri alohida qatorda) — `text-lg font-semibold`. Izoh `text-xs text-muted`, `truncate` bo'lsa to'liq matn `title` da ham. Son lidlarga tegishli bo'lsa butun plitka `Link` (lidlar ro'yxati shu filtr bilan) — TZ "raqam bosilsa ro'yxat", 2 bosish.
- Jadval: `card` ichida, sarlavha qatori `bg-panel-2 text-xs font-medium text-muted`, `th` va birinchi ustun `whitespace-nowrap`; katak `px-4 py-2`; raqam/summa/sana — `text-right tabular-nums`; qiymat yo'q — "—" (0 emas, bo'sh emas); valyutalar qo'shilmaydi, har biri alohida qatorda; jami — `tfoot border-t border-line font-semibold`. Lidlar soni ko'rsatilgan katak — `Link text-primary-text hover:underline` (lidlar ro'yxatiga, filtr bilan). Matnli havolalar ham `text-primary-text` (rangsiz havola yo'q).
- Jadval kengligi konteynerdan oshsa: o'rovchi `overflow-x-auto` + `tabIndex={0} role="region" aria-label={sarlavha}` (klaviatura bilan suriladi, fokus halqasi ko'rinadi); birinchi ustun `sticky left-0 z-10 bg-panel` (sarlavhada `bg-panel-2`). Yon tomonda yashirin ustun borligini o'ng chetdagi soya ko'rsatadi (`shadow-[inset_-8px_0_8px_-8px_rgb(0_0_0/0.4)]`).
- Bo'lim sarlavhasi `h2 text-sm font-semibold` (sahifa `h1` dan keyin `h3` emas). Tushuntirish matni `text-xs text-muted max-w-prose`.
- Ulush ustunchalari (`CountBars`): Ish stoli `Bars` bilan bir xil — chiziq `h-2 rounded-full bg-primary` foni `bg-panel-2`, son va % matnda (rang yolg'iz ma'no bermaydi). Qator lidlarga olib borsa — `Link` (2 bosish).
- Holatlar: birinchi yuklanish — plitka va jadval shaklidagi skeleton (`PageLoader variant="cards"` yoki shu shakl), qator-skeleton emas. Filtr almashganda eski ma'lumot turadi (`keepPreviousData`), lekin kontent `aria-busy` + `opacity-60 transition-opacity` bo'ladi. Butun tab bo'sh bo'lsa (masalan, yo'qotish 0) — 5 ta bo'sh karta emas, bitta `Empty` (nima bo'lgani + "Davrni o'zgartiring" tugmasi). Bo'sh maydon kartalari bitta qatorga yig'iladi ("To'ldirilmagan: Yoshi, Maqsad…").
- Ogohlantirish **matni** har doim `text-warning-text` (`text-warning` ochda oqda 1.8:1). Sariq belgi faqat ma'noli joyda (namuna 0 bo'lsa raqam "—", sariq emas); izoh `title` emas — `Tooltip`/ko'rinadigan matn (teginish va klaviatura uchun).
- Eksport (Excel/PDF): `Button variant="outline"`, kenglik o'zgarmaydi (`min-w-28`), jarayonda ikonka o'rniga `Spinner` + `aria-busy`, matn o'zgarmaydi; xato — `ErrorBox`; muvaffaqiyat — toast "Fayl yuklandi".

## 8. Accessibility

- Kontrast: matn ≥4.5:1, katta matn/ikonka ≥3:1 — yuqoridagi tokenlar tekshirilgan; yangi rang qo'shilsa tekshiriladi.
- Fokus: §5 — `focus-visible:ring-[3px] ring-ring` (to'liq shaffoflik, ≥3:1), chegarali elementda `border-ring`; `outline-none` faqat ring bilan. `ring-ring/50` yolg'iz taqiq.
- Ikonka-tugmada `aria-label` (title yetmaydi). Bildirishnoma soni `aria-label`da.
- Teginish maydoni telefonda ≥44×44, elementlar orasi ≥8px.
- Rang yolg'iz ma'no bermaydi: muddati o'tgan = qizil + ikonka/matn; shaxmatka = rang + afsona + `aria-label`.
- Forma: har maydonda `<label for>`, xato `aria-describedby`, majburiy `*` + `aria-required`.
- Oyna: faqat `Dialog`/`AlertDialog` (Radix: `role`, `aria-modal`, fokus tuzog'i, Esc, fokus qaytishi tayyor); har oynada `DialogTitle`, tavsif yo'q bo'lsa `aria-describedby={undefined}`.
- Klaviatura: kanbanda kartani klaviatura bilan ko'chirish (dnd-kit `KeyboardSensor`) yoki "Etap" menyusi.
- `prefers-reduced-motion`: animatsiyalar (`animate-pulse`, sudrash burilishi, smooth scroll) o'chadi — `motion-reduce:` variantlari.
- Telefonda kiritish maydoni 16px. Matn 12px dan kichik emas.
- Til: hamma matn bitta lug'atda (`src/i18n/uz.ts`), `<html lang>` til bilan almashadi.
