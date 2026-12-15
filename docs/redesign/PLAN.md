# Redizayn rejasi — Uy CRM

Sana: 2026-12-15. Asos: [AUDIT.md](AUDIT.md). Holat: **0–8, 11–12 bo'laklar bajarildi.**

> **15.12.2026 yangilanish (buyurtmachi):** vizual yo'nalish o'zgardi — ko'k `#2671D9` o'rniga indigo accent
> (`#635BDB` och / `#6B63E5` to'q), neytral palitra, ramkali qobiq. Quyidagi §2 dagi rang qiymatlari eskirgan:
> amaldagi tokenlar — `frontend/src/index.css`, qarorlar — `frontend/DESIGN.md`.

Yondashuv: mavjud tizim (zinc palitra, shadcn/Radix, Inter, `DESIGN.md`) saqlanadi va tozalanadi, qayta yozilmaydi.
Backend, API, route'lar, rollar o'zgarmaydi. Yangi kutubxona kerak emas: `radix-ui` paketida `ToggleGroup` va
`Popover` bor, maska va toast o'zimiz yoziladi.
Loyiha qoidasi (`CLAUDE.md`): tasdiqlangan dizayn qarorlari `ui-ux-designer` agenti orqali `frontend/DESIGN.md` ga yoziladi.
Bu fayl — taklif, `DESIGN.md` emas.

## 0. Sizdan kerak bo'lgan qarorlar

| # | Savol | Taklif |
|---|---|---|
| Q1 | Chat API'siz bo'sh sahifa. Menyuda qolsinmi? | Menyudan yashirish, route `/chat` qoladi. Yoki "Tez kunda" belgisi bilan qoldirish |
| Q2 | Etap belgisi hamma joyda sariq (`#FFC861`, TZ). Sariq faqat ogohlantirish bo'lsin desangiz, bu TZ'dan chekinish | Neytral chip (`panel-2`) + etap rangi nuqtasi. Kanban ustun chizig'i etap rangida qoladi |
| Q3 | `.lead-scope` (to'q rejimda lid kartasi uchun alohida kulranglar) — 10.12 dagi buyurtmachi qarori | Olib tashlash: karta umumiy tokenlarda. To'q rejimda farq 1–2% yorqinlik, ko'z bilan deyarli sezilmaydi |
| Q4 | Avatar 7 xil rangda (bezak) | Neytral avatar: `panel-2` fon + bosh harflar |
| Q5 | Mijoz qatori bosilsa eng so'nggi lid ochiladi | Saqlash (mijoz sahifasi API'da yo'q), lekin qatorda "N ta lid" ko'rsatish |

## 1. Navigatsiya

TZ tartibi buzilmaydi — faqat guruhlarga bo'linadi va ajratuvchi qo'shiladi.

```
ESKI (tekis, 12 band)            YANGI (4 guruh, tartib o'sha)
Ish stoli                        ── Ish ─────────────
Lidlar                           Ish stoli
Uchrashuvlar                     Lidlar              [yangi son]
Vazifalar                        Uchrashuvlar
Qo'ng'iroqlar                    Vazifalar           [o'tgan son]
Mijozlar                         Qo'ng'iroqlar
Shaxmatka                        ── Sotuv ───────────
Shartnomalar                     Mijozlar
To'lovlar                        Shaxmatka
Hisobotlar                       Shartnomalar
Chat                             To'lovlar           [kutmoqda]
Sozlamalar                       ── Tahlil ──────────
                                 Hisobotlar
                                 ── Tizim ───────────
                                 Chat (Q1)
                                 Sozlamalar
```

- Guruh sarlavhasi `text-xs text-muted`, yig'ilgan menyuda — ingichka chiziq.
- Ruxsat yo'q band ko'rinmaydi; bo'sh qolgan guruh sarlavhasi ham ko'rinmaydi (operatorda "Tahlil" yo'q).
- **Top bar (desktop, 48px):** chapda global qidiruv (`/` yoki `Ctrl+K`), o'ngda "+ Lid" (primary), qo'ng'iroqcha,
  profil menyusi (ism, rol, mavzu, chiqish). Sidebar pastidagi profil bloki shu menyuga ko'chadi.
- **Telefon:** pastki menyu o'zgarmaydi (4 + "Yana"). "Yana" markazdagi oyna emas, pastdan chiqadigan varaq (guruhlar bilan).
  Top barda qidiruv ikonkasi → to'liq ekranli qidiruv.

## 2. Tokenlar

Qiymatlar `DESIGN.md §1` dagidek, WCAG hisoblari o'sha. O'zgarishlar:

| Token | To'q | Och | O'zgarish |
|---|---|---|---|
| `primary` | `#2671D9` | `#2671D9` | o'zgarmaydi — yagona accent: asosiy tugma, faol holat |
| `primary-text` | `#5B9BF5` | `#1D5FBF` | fokus halqasi, faol menyu/tab matni, havola |
| `accent` | — | — | **olib tashlanadi** → `primary-text` |
| `card-head/field/feed` | — | — | **Q3 bo'lsa olib tashlanadi** → `panel` / `panel-2` / `bg` |
| `stage` | `#FFC861` | | **Q2 bo'lsa** faqat kanban ustun belgisida (son) qoladi |
| `success/warning/danger` | o'sha | o'sha | faqat status: vazifa holati, to'lov, shaxmatka, xato |
| `bg, panel, panel-2, line, input, text, muted, faint, overlay` | o'sha | o'sha | o'zgarmaydi |

**Tipografika** (Inter, `tabular-nums` hamma raqamda):

| Klass | px / qator | Og'irlik | Qayerda |
|---|---|---|---|
| `text-xs` | 12 / 16 | 500 | yorliq, jadval sarlavhasi, vaqt, belgi |
| `text-sm` | 14 / 20 | 400 / 500 | asosiy matn, jadval katagi, tugma |
| `text-base` | 16 / 24 | 400 | telefonda kiritish maydoni |
| `text-lg` | 18 / 26 | 600 | sahifa sarlavhasi, oyna sarlavhasi |
| `text-xl` | 20 / 28 | 600 | faqat lid kartasidagi ism |
| `text-kpi` | 32 / 36 | 600 | faqat Ish stoli signal raqamlari |

**Spacing** (4px qadam): `1`=4 ikonka–matn · `2`=8 element orasida · `3`=12 karta ichida (zich) · `4`=16 bo'lim ichida ·
`6`=24 bo'limlar orasida · `8`=32 sahifa bloklari. Sahifa chekkasi: telefon 16, desktop 24.
**Zichlik:** jadval qatori 40px (desktop), mobil karta-qator ≥56px, tugma/maydon 36px (telefonda 44px).
**Radius:** o'zgarmaydi (`sm` 6 · `md` 8 · `lg` 10 · `xl` 14). **Soya:** o'zgarmaydi (xs tugma/maydon, sm karta,
md menyu, lg oyna).
**Harakat:** 150ms `ease-out` (hover, ochilish), 200ms (yon panel, varaq). `prefers-reduced-motion` — o'chadi (mavjud).

**Format (bitta joy — `lib/format.ts`):** pul `1 500 000 so'm` / `$12 500` (bo'sh = "—"); sana `15 dek 2026`,
joriy yilda `15 dek`; vaqt bilan `Bugun, 15:00` / `15 dek, 15:00`; davr `1–31 dek 2026`; telefon `+998 90 123 45 67`.
Xom ISO sana ekranda ko'rinmaydi.

## 3. Wireframe'lar

### 3.1 Lidlar — ro'yxat (desktop 1440)

```
┌──────────┬────────────────────────────────────────────────────────────────────────────┐
│ U Uy CRM │ [⌕ Lid, telefon…        Ctrl K]                [+ Lid]  🔔3  (Rahbar ▾)   │ 48px
│──────────├────────────────────────────────────────────────────────────────────────────┤
│ ISH      │ Lidlar   [Kanban|Ro'yxat]  [⌕ Qidirish…] [Filtr 2]      214 ta · $1,2 mln ⋯│
│ ▌Lidlar 4│ ┌ Filtr chiplari: Etap: Yangi ×  Mas'ul: Dilnoza ×   Tozalash ───────────┐ │
│ Vazifa 6 │ ├──┬──────────────────┬───────────┬──────────┬────────┬──────────────┬───┤ │
│ ...      │ │☐ │ Mijoz         ▲▼ │ Etap      │ Mas'ul   │ Summa▼ │ Keyingi      │   │ │ sticky
│ SOTUV    │ ├──┼──────────────────┼───────────┼──────────┼────────┼──────────────┼───┤ │
│ ...      │ │☐ │ Smoke Test       │ ● Ko'tar. │ Dilnoza  │  $12 k │ ● Bugun 15:00│📞▾│ │ 40px
│          │ │  │ +998 93 555 00 11│           │          │        │              │   │ │ hover'da
│          │ │☐ │ Demo Xaridor     │ ● Yangi   │ Dilnoza  │      — │ ▲ Vazifasiz  │   │ │ amallar
│          │ ├──┴──────────────────┴───────────┴──────────┴────────┴──────────────┴───┤ │
│          │ │ 1–50 / 214                                        [‹ Oldingi] [Keyingi ›]│ │
└──────────┴────────────────────────────────────────────────────────────────────────────┘
⋯ = Eksport, Import (ROP).  ▲▼ = faqat API qo'llaydigan ustunlar: Yaratilgan, Etapga o'tgan, Oxirgi faollik, Summa.
```

### 3.2 Lidlar — ro'yxat (telefon 390)

```
┌──────────────────────────────┐
│ Lidlar            [⌕] [+] [⋯]│
│ [Kanban|Ro'yxat]   [Filtr 2] │
│ 214 ta · $1,2 mln            │
├──────────────────────────────┤
│ Smoke Test           $12 000 │ ≥56px, butun karta = havola
│ +998 93 555 00 11            │
│ ● Ko'tarmadi · ● Bugun 15:00 │
├──────────────────────────────┤
│ Demo Xaridor               — │
│ +998 97 700 11 22            │
│ ● Yangi lid · ▲ Vazifasiz    │
├──────────────────────────────┤
│        [Ko'proq ko'rsatish]  │
└──────────────────────────────┘
[Ish stoli][Lidlar][Vazifa][Yana]
```

Tanlash (ommaviy amal) telefonda karta ustida uzoq bosish bilan.

### 3.3 Ish stoli (operator, desktop)

```
┌────────────────────────────────────────────────────────────────────────────┐
│ Salom, Dilnoza!                     [Bugun|Kecha|Hafta|Oy|Davr ▾]          │
│                                                                            │
│ BUGUN QILISH KERAK                                         Vazifalar →     │
│ ┌────────────────────────────────────────────────────────────────────────┐ │
│ │ ○ Qo'ng'iroq · Smoke Test         ● 2 kun o'tgan         [📞] [Bajarildi]│ │
│ │ ○ Vazifa · Demo Xaridor           ● Bugun 15:00          [📞] [Bajarildi]│ │
│ │ + yana 4 ta                                                             │ │
│ └────────────────────────────────────────────────────────────────────────┘ │
│                                                                            │
│  Muddati o'tgan   Vazifasiz lid   Ishlanmagan   Javobsiz qo'ng'iroq        │ signal
│  6                0               0             0                          │ 32px
│                                                                            │
│ Ko'rsatkichlar (ixcham qatorlar, bosilsa ro'yxat)                          │
│  Yangi lidlar 0 · Ishda 4 · Sifatli 0/0 · Uchrashuv 0 · Qo'ng'iroq 0/0     │
│                                                                            │
│ ┌ Voronka ───────────────────────────┐ ┌ Manbalar ──────────────────────┐  │
│ └────────────────────────────────────┘ └────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
ROP: "Bugun" bloki o'rnida — tasdiq kutayotgan to'lovlar va xodimlar reytingi; Reja/fakt va Tushum ko'rinadi.
Operator: Tushum, Bron, Sotuv plitkalari ko'rsatilmaydi.
```

### 3.4 Lid kartasi (desktop) — tuzilma saqlanadi, qo'shimchalar

```
┌ ← Smoke Test                         ⋯ ┬ [Skript][Qo'ng'iroq][Uchrashuv][Kvartira][To'lov]  [📞 Qo'ng'iroq] ┐
│   +998 93 555 00 11                    │                                                               │
│   #30001  [+ teg]                      │  lenta …                                                      │
│   Sotuv bo'limi                        │                                                               │
│   Ko'tarmadi (6 kun)                 ▾ │                                                               │
│   ▬▬▬▬▬▭▭▭▭▭▭                          │                                                               │
│   ┌ Keyingi: Qo'ng'iroq · 2 kun o'tgan ┐  ← YANGI: bosilsa bajarish (natija)                          │
│   └────────────────────────────────────┘│                                                               │
│ [Asosiy] [Fayllar] [Ofis 0/10]       ⋯ │                                                               │
│ Mas'ul    [Dilnoza          ▾]         │                                                               │
│ Telefonlar +998 93 555 00 11  [+]      │  ← YANGI: kontakt raqamlari Asosiy tab tepasida               │
│ …                                      │ [Izoh|Vazifa]  ________________________________  [Yozish]     │
└────────────────────────────────────────┴───────────────────────────────────────────────────────────────┘
```

## 4. Asosiy vazifalarda qadamlar (bosish soni, matn kiritish hisobga olinmaydi)

| Vazifa | Hozir | Keyin | Nima o'zgaradi |
|---|---|---|---|
| Raqam bo'yicha lidni topish (istalgan sahifadan) | 3 | 1–2 | Global qidiruv: `Ctrl K`/bosish → yozish → Enter |
| Muddati o'tgan vazifani bajarish (telefon) | 4 | 2 | Ish stolida "Bugun" bloki; Vazifalarda sukut — bo'sh bo'lmagan tab |
| Ro'yxatdan lidga qo'ng'iroq | 3 | 1 | Qatordagi 📞 |
| Ro'yxatdan etapni o'zgartirish | 3 | 2 | Qatordagi Etap ▾ (shartli etapda oyna avvalgidek ochiladi) |
| Lid kartasida keyingi vazifani bajarish | 3 (lenta oxiriga scroll) | 2 | Sarlavhadagi "Keyingi" chip |
| Yangi lid (istalgan sahifadan) | 3 | 2 | Top bardagi "+ Lid" |
| Eng uzoq ishlanmagan lidni topish | imkonsiz (saralash yo'q) | 2 | Ustun bo'yicha saralash |
| To'lovni tasdiqlash (ROP) | 2 | 2 | o'zgarmaydi; ROP Ish stolida ham ko'rinadi |

## 5. Ishlar tartibi (har bo'lak — alohida commit, `main` ga)

Har bo'lakdan keyin: `npm run lint && npm run build`, 390/768/1440, dark/light screenshot, konsol, eski funksiyalar
ro'yxati bo'yicha tekshiruv.

| # | Bo'lak | Fayllar | Bog'liqlik |
|---|---|---|---|
| 0 | Tasdiqlangan qarorlarni `ui-ux-designer` orqali `DESIGN.md` ga yozish | `frontend/DESIGN.md` | tasdiqdan keyin |
| 1 | Tokenlar: `accent` → `primary-text`; Q2–Q4 bo'yicha; `format.ts` — yagona sana/davr formati | `index.css`, `lib/format.ts` | 0 |
| 2 | Umumiy komponentlar (1): `SegmentedControl`, `SearchInput`, `Pagination`, `toast()`, `ListSkeleton` | `components/` | 1 |
| 3 | Umumiy komponentlar (2): `DataTable` (sticky sarlavha, saralash `?ordering=`, tanlash, qator amallari, <768px karta), `FieldError` + `ApiError` maydon xatolari, `PhoneInput`, `MoneyInput`, `useUnsavedGuard` | `components/`, `api/client.ts` | 2 |
| 4 | Layout: guruhli sidebar, top bar (qidiruv, "+ Lid", profil menyusi), mobil "Yana" varag'i, global qidiruv | `Layout.tsx`, yangi `GlobalSearch.tsx` | 2 |
| 5 | **Lidlar** (eng ko'p ishlatiladi): ro'yxat → `DataTable`, mobil kartalar, saralash, qator amallari, ixcham sarlavha, filtr chiplari | `LeadsPage`, `leads/*` | 3, 4 — **shu yerda to'xtab, screenshot ko'rsataman** |
| 6 | Lid kartasi: "Keyingi" chip, kontakt raqamlari Asosiy'da, `useUnsavedGuard`, (Q3) | `LeadPage`, `lead/*` | 5 |
| 7 | Ish stoli: "Bugun" bloki, rolga qarab plitkalar, davr popover | `DashboardPage`, `dashboard/*` | 5 |
| 8 | Vazifalar: sukut tab, bo'sh holatlar, `ListSkeleton` | `TasksPage`, `TaskItem` | 2 |
| 9 | Shartnomalar, To'lovlar, Qo'ng'iroqlar, Mijozlar → `DataTable` / mobil karta, `SegmentedControl`, `SearchInput` | 4 sahifa | 3 |
| 10 | Formalar: maydon xatolari, maska, saqlanmagan o'zgarish (Yangi lid, Shartnoma, To'lov, Xodim, Etap…) | oynalar | 3 |
| 11 | Uchrashuvlar (hafta grid), Shaxmatka filtr qatori, Sozlamalar chap navigatsiyasi | 3 sahifa | 2 |
| 12 | Login: parolni ko'rsatish, xato maydon ostida | `LoginPage` | 3 |
| 13 | Tozalash: xom `<button>`, native checkbox, `text-[10px]`; `README`, `HANDOFF` yangilash | hamma | oxirida |

## 6. API qo'llamaydigan narsalar (soxtalashtirilmaydi)

- Mijozlar ro'yxatida saralash — `ordering_fields` e'lon qilinmagan, bo'lak 9 da tekshiriladi; qo'llamasa UI'da bo'lmaydi.
- Vazifalarda qidiruv — `/tasks/` da `search` yo'q, qo'shilmaydi.
- Chat — API yo'q (Q1).
- Global qidiruv faqat lidlar va mijozlar bo'yicha (shartnoma raqami — `/contracts/?q=` bor, 2-navbatda qo'shish mumkin).
