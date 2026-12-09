# Uy CRM — roadmap

Holat: **2026-12-09**. Bosqichlar TZ va [../PLAN.md](../PLAN.md) bo'yicha; muddatlar taxminiy (bir dasturchi + Claude Code).

Belgilar: ✅ tayyor · 🔄 jarayonda · ⏳ navbatda · ❓ qaror kutilmoqda

## Umumiy ko'rinish

| Bosqich | Mazmuni | Backend | Frontend |
|---|---|---|---|
| 0. Poydevor | Docker, Django, 3 rol, OpenAPI | ✅ | ✅ |
| 1. MVP | Sozlamalar, lidlar, vazifa/izoh, uchrashuvlar, sayt/Meta, dashboard | ✅ | ✅ |
| 2. Sotuv | Telefoniya, Telegram, taqsimlash, eslatmalar, Excel import | ✅ | ✅ (telefoniya UI qisman) |
| 3. Qurilish | Shaxmatka, bron, sotuv, shartnoma, grafik, to'lovlar, qarzdorlik | ✅ | 🔄 (yangi API'ga o'tkazish) |
| 4. Kengaytirish | Hisobotlar, SMS, Payme/Click, yagona chat | ⏳ | ⏳ |
| 5. Production | Server, xavfsizlik, zaxira, monitoring, CI | ⏳ | ⏳ |

## Yaqin navbat

### A. Frontendni yakunlash — 🔄 (2–3 kun)
- [ ] `frontend/BACKEND_TODO.md` jadvalidagi o'zgarishlarni frontendga olish (bekor qilish, skriptlar, teglar soni,
      shaxmatka popup'i, `has_future_task`, `source_id` bo'yicha filtr).
- [ ] Operator va ofis menejeri rollarida brauzerda to'liq sinov (hozir faqat ROP ko'rilgan).
- [ ] Lid kartasida qo'shimcha maydonlarni chizish va etapning majburiy maydonlarini o'tish oynasida so'rash (TODO #10).
- [ ] Telefoniya UI: kartadan qo'ng'iroq bor; qolgani — kiruvchi qo'ng'iroq xabaridan lid kartasini ochish,
      qo'ng'iroqlar ro'yxati, yozuvni tinglash.
- **Tayyor sharti:** har rol o'z kunlik ishini faqat brauzerda bajara oladi; lint/build toza.

### B. Hisobotlar moduli (`reports`) — ⏳ (1,5–2 hafta)
Hozir frontendda "Hisobotlar" sahifasi faqat xodimlar reytingini (`dashboard/staff`) ko'rsatadi.
- [ ] Marketing: manba/kampaniya bo'yicha lid, sifatli lid, uchrashuv, sotuv; **lid narxi** — reklama xarajati jadvali
      (manba × oy × summa, ROP kiritadi).
- [ ] Mijoz portreti: xona soni, byudjet, manba, qo'shimcha maydonlar bo'yicha taqsimot.
- [ ] Yo'qotishlar: sabab × etap × xodim, davr bo'yicha.
- [ ] Moliya: tushum, kutilgan, qarzdorlik yoshi (0–30, 31–60, 60+ kun), valyuta bo'yicha alohida.
- [ ] KPI: xodim × davr, reja/fakt.
- [ ] Sotuv prognozi: voronkadagi summa × etap konversiyasi.
- [ ] Eksport: Excel (`openpyxl`, bor) va PDF. Eksport faqat ROP; har eksport audit jurnaliga.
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
