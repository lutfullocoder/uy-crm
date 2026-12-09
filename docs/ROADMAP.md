# Uy CRM — roadmap

Holat: **2026-12-09**. Bosqichlar TZ va [../PLAN.md](../PLAN.md) bo'yicha; muddatlar taxminiy (bir dasturchi + Claude Code).

Belgilar: ✅ tayyor · 🔄 jarayonda · ⏳ navbatda · ❓ qaror kutilmoqda

## Umumiy ko'rinish

| Bosqich | Mazmuni | Backend | Frontend |
|---|---|---|---|
| 0. Poydevor | Docker, Django, 3 rol, OpenAPI | ✅ | ✅ |
| 1. MVP | Sozlamalar, lidlar, vazifa/izoh, uchrashuvlar, sayt/Meta, dashboard | ✅ | ✅ |
| 2. Sotuv | Telefoniya, Telegram, taqsimlash, eslatmalar, Excel import | ✅ | ✅ (telefoniya UI qisman) |
| 3. Qurilish | Shaxmatka, bron, sotuv, shartnoma, grafik, to'lovlar, qarzdorlik | ✅ | ✅ (rollar bo'yicha brauzer sinovi qoldi) |
| 4. Kengaytirish | Hisobotlar, SMS, Payme/Click, yagona chat | 🔄 (hisobotlar tayyor) | 🔄 (hisobotlar tayyor) |
| 5. Production | Server, xavfsizlik, zaxira, monitoring, CI | ⏳ | ⏳ |

## Yaqin navbat

### A. Frontendni yakunlash — 🔄 (2–3 kun)
- [x] `frontend/BACKEND_TODO.md` jadvalidagi o'zgarishlarni frontendga olish (`36b4d79`).
- [ ] Operator va ofis menejeri rollarida brauzerda to'liq sinov (hozir faqat ROP ko'rilgan).
- [ ] Lid kartasida qo'shimcha maydonlarni chizish va etapning majburiy maydonlarini o'tish oynasida so'rash (TODO #10).
- [ ] Telefoniya UI: kartadan qo'ng'iroq bor; qolgani — kiruvchi qo'ng'iroq xabaridan lid kartasini ochish,
      qo'ng'iroqlar ro'yxati, yozuvni tinglash.
- **Tayyor sharti:** har rol o'z kunlik ishini faqat brauzerda bajara oladi; lint/build toza.

### B. Hisobotlar moduli (`reports`) — 🔄 tayyor, PDF eksport qoldi
Hozir frontendda "Hisobotlar" sahifasi faqat xodimlar reytingini (`dashboard/staff`) ko'rsatadi.
- [x] Marketing: manba/kampaniya bo'yicha lid, sifatli lid, uchrashuv, sotuv; **lid narxi** — reklama xarajati jadvali
      (manba × oy × summa, ROP kiritadi).
- [x] Mijoz portreti: xona soni, byudjet, manba, qo'shimcha maydonlar bo'yicha taqsimot.
- [x] Yo'qotishlar: sabab × etap × xodim, davr bo'yicha.
- [x] Moliya: tushum, kutilgan, qarzdorlik yoshi (1–30, 31–60, 60+ kun), valyuta bo'yicha alohida.
- [x] KPI: xodim × davr, reja/fakt.
- [x] Sotuv prognozi: voronkadagi summa × etap konversiyasi.
- [x] Eksport: Excel. Eksport faqat ROP; har eksport jurnalga (`reports/exports`).
- [ ] Eksport: PDF (kirill harfli ismlar uchun shrift kerak — DejaVu kabi TTF repoga qo'shiladi).
- [x] Frontend: "Hisobotlar" sahifasida 6 ta tab, Excel tugmasi, Marketing tabida "Reklama xarajati" oynasi.
- **Tayyor sharti:** dashboard raqamlari bilan hisobot raqamlari bir xil chiqadi (test bilan).

### C. SMS — ⏳ (3–4 kun) — provayder ❓ (Eskiz yoki Play Mobile)
- [ ] Provayder adapteri (bitta interfeys, ikkinchisini keyin qo'shish oson bo'lsin), jo'natish jurnali, qayta urinish.
- [ ] Mijozga: uchrashuv eslatmasi, to'lov eslatmasi, muddati o'tgan to'lov. Matn shablonlari sozlamalarda.
- [ ] Rozilik/opt-out maydoni mijozda.

### D. Payme / Click — ⏳ (1 hafta) — ❓ to'lovni avtomatik tasdiqlash kerakmi
- [ ] Shartnoma bo'yicha to'lov havolasi, provayder callback'i → `Payment` (avto-tasdiq yoki ROP tasdig'i).
- [ ] Merchant API protokoli (Payme: JSON-RPC; Click: prepare/complete), imzo tekshiruvi, idempotentlik.

### E. Yagona chat — ⏳ (1,5 hafta) — ❓ qaysi turi
- Variant 1: mijoz yozishmalari (Telegram bot, Instagram Direct) lid kartasida.
- Variant 2: xodimlar ichki chati.
- TZ menyusida "Chat" bor; frontendda hozir bo'sh holat. Qaror kerak (BACKEND_TODO #20).

### F. Real vaqt (WebSocket) — ⏳ (3–4 kun)
- [ ] Django Channels: yangi lid, kiruvchi qo'ng'iroq, shaxmatka holati, bildirishnomalar jonli.
- Hozir frontend so'rov bilan yangilaydi (polling) — ishlaydi, lekin kechikish bor.

## Production — ⏳ (1 hafta) — batafsil [DEPLOYMENT.md](DEPLOYMENT.md)

- [ ] ❓ Server joyi (O'zbekiston shaxsiy ma'lumotlar qonuni — yurist bilan).
- [ ] gunicorn + nginx (bitta domen: frontend statik + `/api`), HTTPS.
- [ ] Fayllar S3 turidagi saqlashga (pasport, chek, shartnoma, yozuv), shaxsiy fayllar faqat ruxsat bilan.
- [ ] Meta sahifa tokeni va pasport ma'lumotlarini shifrlash.
- [ ] ROP uchun 2FA, login urinishlarini cheklash.
- [ ] Audit jurnali (kim nimani eksport qildi, ko'rdi, o'zgartirdi) — hozir faqat lid voqealari bor.
- [ ] Kunlik baza zaxirasi + tiklashni sinash.
- [ ] Sentry (xatolar), oddiy uptime monitoring, Celery navbat monitoringi.
- [ ] CI: GitHub Actions — pytest, migratsiya tekshiruvi, sxema tekshiruvi, frontend lint/build.
- [ ] onlinePBX va Meta'ni haqiqiy akkauntda bir marta tekshirish.
- **Tayyor sharti:** jamoa 1 hafta faqat shu tizimda ishlaydi (TZ MVP qabul sharti).

## Keyinroq (TZ'dan tashqari g'oyalar)

- Bir nechta voronka (hozir qaror: bitta).
- Mobil ilova yoki PWA (ofis menejeri uchun).
- Mijoz shaxsiy kabineti (to'lov grafigi, qarzdorlik).
- Sun'iy intellekt: qo'ng'iroq yozuvini matnga o'girish va xulosa.

## Ochiq savollar

To'liq ro'yxat: [DECISIONS.md](DECISIONS.md#ochiq-savollar).
