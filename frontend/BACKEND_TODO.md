# Backend uchun TODO (frontend ehtiyojlari)

Frontend birinchi versiyasini yozishda topilgan kamchiliklar.

## Holat (2026-12-09): 20-banddan tashqari hammasi backendda yopildi

`npm run gen:api` bilan tiplarni yangilang va vaqtinchalik yechimlarni olib tashlang.

**Frontend moslashtirildi (2026-12-09):** tiplar qayta yaratildi, 1–19 va 21–23 bandlar uchun vaqtinchalik yechimlar olib tashlandi. 10-band ham bajarildi, 20-band (chat) backendda ochiq.

| # | Yechim |
|---|---|
| 1 | `?page_size=` (max 200) — barcha sahifalangan ro'yxatlarda |
| 2 | `leads/summary/` — sxemada oddiy massiv, `page`/`ordering` yo'q |
| 3 | `tasks/` (`lead`, `responsible`, `bucket`, `due_from`, `due_to`) va `notes/` (`lead`) parametrlari sxemada |
| 4 | `tasks/counts/?responsible=all\|<id>` (ROP); `leads_without_task` ham shu tanlovga mos |
| 5 | Lead'da `has_future_task` — etapning "vazifa" sharti bilan bir xil mantiq |
| 6 | `auth/login/` javobi: `LoginResponse {access, refresh, user}` |
| 7 | `FeedItem.data` — `FeedData` = `oneOf [Event, Note, Task]` (`type` bo'yicha) |
| 8 | Lead'da `name` (= `contact.full_name`, faqat o'qish); PATCH/move dagi `name` shuni o'zgartiradi |
| 9 | `ChessUnit.deal`: `{type, id, can_open, lead_id, contact_name, expires_at}`; begona mijoz ismi berilmaydi |
| 10 | Bajarildi (2026-12-09): kartada «Qo'shimcha ma'lumot» / «Ofis kartochkasi», o'tish oynasida majburiy maydonlar |
| 11 | `config/settings/` — sxemada bitta `CompanySettings` obyekt |
| 12 | `contract-templates/placeholders/` va `apartments/{id}/installment/` — oddiy massiv |
| 13 | `stages/{id}/archive/` tanasi (`ArchiveStage {move_to}`) sxemada bor |
| 14 | bookings/sales, notifications (`unread`), config ro'yxatlari (`include_inactive`) parametrlari sxemada |
| 15 | Dashboard `by_source[].source_id` (null — manba ko'rsatilmagan) |
| 16 | `Contract.totals` — `Totals` tipi |
| 17 | `POST /contracts/{id}/cancel/ {reason, refund_amount?}` = sotuvni bekor qilish so'rovi. Ofis menejeri so'raydi (`cancel_requested: true`), ROP `realty/sales/{id}/approve-cancel/` bilan tasdiqlaydi yoki o'zi so'rasa darhol bekor. Sotuv bekor bo'lsa shartnoma avtomatik bekor bo'ladi. Operatorga 403 |
| 18 | `GET /contract-templates/{id}/file/` + `file_name` maydoni |
| 19 | `Contract.client_phone` (asosiy raqam) |
| 20 | **Ochiq** — 2-bosqich (chat turi aniqlanmagan) |
| 21 | `GET /leads/tag-counts/` — lidlar filtrlari bilan bir xil parametrlar, `[{tag, count}]`, faol teglar 0 bilan ham |
| 22 | `/config/scripts/` (`title`, `body`, `stage` null = umumiy). Lid kartasi: `?for_stage=<etap id>`. O'zgartirish — ROP |
| 23 | `POST /config/tags/` endi hamma xodimga ochiq (nom bir xil bo'lsa mavjud teg 200 bilan qaytadi); tahrirlash/o'chirish — ROP |

---

1. **`/api/leads/` da `page_size` yo'q.** Kanban har etapni alohida `?stage=` bilan 50 tadan yuklaydi ("Ko'proq ko'rsatish").
   `page_size_query_param` (masalan, max 200) qo'shilsa ustunlarni kamroq so'rov bilan to'ldirish mumkin.
2. **`/api/leads/summary/` sxemasi noto'g'ri.** Haqiqatda oddiy massiv qaytaradi, OpenAPI'da esa `PaginatedStageSummaryList`.
   Sahifalash parametrlari (`page`, `ordering`) ham ortiqcha. Frontend ikkalasini ham qabul qiladi.
3. **`/api/tasks/` va `/api/notes/` query parametrlari sxemada yo'q:** `lead`, `bucket`, `responsible`, `due_from`, `due_to`.
   Ishlaydi, lekin tiplanmagan. `@extend_schema(parameters=...)` qo'shish kerak.
4. **`/api/tasks/counts/` faqat shaxsiy.** ROP "barcha xodimlar" vazifalarini ko'rganda hisoblagichlar mos kelmaydi
   (frontend bu rejimda sonlarni yashiradi). `?responsible=all|<id>` qo'llab-quvvatlansin.
5. **Etapning `task` talabi vs `next_task_due`.** Backend *kelajakdagi* ochiq vazifani talab qiladi, `next_task_due` esa eng yaqin
   ochiq vazifa (muddati o'tgani ham). Muddati o'tgan + kelajakdagi vazifa bo'lsa frontend keraksiz "vazifa qo'ying" so'raydi.
   Lead serializerga `has_future_task` (yoki `next_future_task_due`) qo'shilsa aniq bo'ladi.
6. **`/api/auth/login/` javob sxemasi bo'sh** (`200: null`). `access`/`refresh` maydonlari hujjatlashtirilsin.
7. **`FeedItem.data` — umumiy obyekt.** `event` uchun `EventSerializer` sxemada umuman yo'q; frontend tipni qo'lda yozgan
   (`LeadEvent`). `PolymorphicProxySerializer` yoki `oneOf` bilan event/note/task tiplari berilsa yaxshi.
8. **Lead'da `name` o'qilmaydi.** `PATCH /leads/{id}/` va `move` `name` qabul qiladi, lekin `Lead` javobida yo'q.
   Bu kontakt ismimi yoki bitim nomimi — aniqlashtirish kerak. Frontend hozircha `PATCH /contacts/{id}/` bilan ismni o'zgartiradi.
9. **Shaxmatka katagida bron/sotuv ma'lumoti yo'q.** `ChessUnit` da bron qilingan/sotilgan kvartira uchun lid, mijoz, bron
   muddati yo'q — popup'da ko'rsatish uchun foydali (`booking: {lead_id, contact_name, expires_at}` kabi).
10. **Etapning majburiy maxsus maydonlari.** `required_fields` (id lar) uchun maydon ta'riflari `/config/fields/` da bor;
    frontend hali custom maydonlarni chizmaydi — backend xatosini ko'rsatadi xolos. (Bu frontend TODO, backendda o'zgarish shart emas.)

## Ikkinchi bosqich (dashboard, kalendar, sozlamalar, uylar, shartnomalar)

11. **`/api/config/settings/` bitta obyekt qaytaradi**, sxemada esa sahifalangan ro'yxat. Frontend obyekt deb oladi.
12. **`/api/contract-templates/placeholders/` va `/api/realty/apartments/{id}/installment/` massiv qaytaradi**, sxemada sahifalangan.
13. **`POST /api/config/stages/{id}/archive/` tanasi (`move_to`) sxemada yo'q.**
14. **Hujjatlanmagan query parametrlar:** bookings/sales (`lead`, `apartment`, `status`, `cancel_requested`),
    notifications (`unread`), config ro'yxatlari (`include_inactive`). Ishlaydi, lekin tiplanmagan.
15. **Dashboard `by_source` da manba `id` si yo'q**, faqat nomi. Raqam bosilganda lidlar filtri nom bo'yicha topiladi —
    nomi bir xil ikki manba bo'lsa adashadi. `source_id` qo'shilsin.
16. **`Contract.totals` sxemada umumiy obyekt** (`SerializerMethodField`). `@extend_schema_field(TotalsSerializer)` qo'shilsa
    frontend qo'lda yozgan `ContractTotals` tipi kerak bo'lmaydi.
17. **Shartnomani bekor qilish endpointi yo'q** (`cancelled` holati, `cancel_reason` bor). Sotuv bekor qilinganda avtomatikmi?
    Frontend hozir bekor qilish tugmasini ko'rsatmaydi.
18. **Yuklangan Word shablonni qayta yuklab olib bo'lmaydi** — `ContractTemplate` javobida fayl havolasi yo'q
    (`file` faqat yozish uchun). `GET /contract-templates/{id}/file/` foydali bo'lardi.
19. **Shartnomalar ro'yxatida mijoz telefoni yo'q** — qarzdorlarga qo'ng'iroq qilish uchun `client_phone` qo'shilsa qulay.

## Dizayn tizimi (TZ 11) bo'yicha

20. **Chat uchun API yo'q.** Menyuda "Chat" bandi bor (TZ tartibi), sahifa hozircha bo'sh holat ko'rsatadi.
    Ichki chat (xodimlar) yoki mijoz yozishmalari (Telegram/Instagram) — qaysi biri kerakligini aniqlab, endpoint qo'shilsin.
21. **Teglar bo'yicha lidlar soni yo'q.** Filtr panelining o'ng ustunida har teg yonida son bo'lishi kerak (DESIGN.md §7).
    `/api/leads/summary/` ga `by_tag` yoki `/api/config/tags/?with_counts=1` kerak.
22. **Skript (suhbat skripti) API'si yo'q.** Lid kartochkasidagi o'ng tugmalar ustunida TZ "Skript" bandini ham ko'rsatadi.
23. **Yangi teg yaratish faqat ROP sozlamalarida.** Lid kartochkasida "+ teg" faqat mavjud teglardan tanlaydi.
