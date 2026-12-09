# Uy CRM — frontend

React 19 + TypeScript + Vite, React Router, TanStack Query, Tailwind CSS v4, dnd-kit (kanban).

## Ishga tushirish

Backend Docker'da `http://localhost:8000` da ishlab turgan bo'lishi kerak.

```bash
npm install
npm run dev          # http://localhost:5173
```

Backendda CORS yo'q, shuning uchun brauzer faqat Vite serveriga murojaat qiladi:
`vite.config.ts` dagi proxy `/api` va `/media` ni `http://localhost:8000` ga uzatadi.
Boshqa manzil kerak bo'lsa: `VITE_BACKEND_URL=http://host:port npm run dev`.

> Faqat lokal dev uchun: demo foydalanuvchilar dev bazada bor (masalan `rop`). Parollarni bu yerga yozmang.

## Buyruqlar

| Buyruq | Nima qiladi |
|---|---|
| `npm run dev` | Dev server (HMR) |
| `npm run build` | Typecheck + production build (`dist/`) |
| `npm run lint` | oxlint (ogohlantirishlar ham xato) + `tsc -b` |
| `npm run typecheck` | Faqat `tsc -b` |
| `npm run gen:api` | `src/api/schema.d.ts` ni backend OpenAPI sxemasidan qayta yaratadi |

`gen:api` `openapi-typescript` ni `npx` orqali o'zining TypeScript 5 bilan ishga tushiradi
(loyiha TypeScript 7 da, openapi-typescript esa TS 5 API'siga bog'langan). Backend API o'zgarganda
shu buyruqni ishga tushiring va `npm run lint` bilan tekshiring.

## Tuzilma

```
src/
  api/        client.ts (fetch + JWT + 401 da refresh, fayl yuklab olish), queries.ts (lidlar, dashboard),
              deals.ts (qo'ng'iroq, bron/sotuv, uchrashuv), notifications.ts, config.ts (sozlamalar),
              contracts.ts (shartnoma, to'lov, shablon), reports.ts (hisobotlar, reklama xarajati), schema.d.ts (generatsiya), types.ts
  auth/       AuthContext — login/logout, joriy foydalanuvchi va rol
  components/ Layout (menyu, qo'ng'iroqcha), MoveDialog, DealDialog, MeetingDialog, contracts/, ui
  lib/        format (pul, sana, telefon), stageRules (etap talablari)
  pages/      Dashboard, Lidlar (kanban + ro'yxat), Lid kartasi, Vazifalar, Kalendar, Uylar (shaxmatka),
              Shartnomalar, To'lovlar, Qo'ng'iroqlar, Hisobotlar (faqat ROP; tablari pages/reports/), Sozlamalar (faqat ROP)
```

Telefonda pastki menyuda 6 ta bo'lim bor; To'lovlar va Sozlamalar faqat kompyuter menyusida
(to'lovni shartnoma kartasidan ham kiritish mumkin).

## Dizayn

Tokenlar va qoidalar — [DESIGN.md](DESIGN.md) (ui-ux-designer agenti yuritadi, qo'lda tahrirlanmaydi).
Ranglar faqat token nomi bilan (`bg-panel`, `text-muted`, `bg-danger/15` …), xom hex yoki `slate-*` ishlatilmaydi.
Sukut — to'q rejim; och rejim `<html data-theme="light">` (menyudagi quyosh/oy tugmasi, `localStorage`).
Lid kartochkasi `.lead-scope` ichida har doim to'q. Shrift — Inter (`@fontsource-variable/inter`).

## Rollar

`/api/auth/me/` dagi `role`: `operator`, `office_manager`, `rop`. Sozlamalar menyusi va sahifasi faqat ROP uchun;
ROP'ga qo'shimcha: mas'ulni almashtirish, mas'ul bo'yicha filtr, "barcha xodimlar" vazifalari, dashboarddagi xodimlar jadvali,
rejalar, hisobotlar (marketing, KPI, moliya, yo'qotishlar, mijoz portreti, prognoz) va Excel eksport, reklama xarajati,
ish jadvali va dam olish kunlari, Excel import, to'lovlarni tasdiqlash/rad etish, bron bekor qilish so'rovini tasdiqlash.
Bron, sotuv, shartnoma va to'lovni ofis menejeri yoki ROP kiritadi; operator faqat ko'radi.
Ma'lumot doirasini (kim qaysi lidni ko'radi) backend cheklaydi.

Backendda yetishmayotgan narsalar: [BACKEND_TODO.md](BACKEND_TODO.md).
