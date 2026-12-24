# Uy CRM — roadmap

Holat: **2026-12-09**. Bosqichlar TZ va [../PLAN.md](../PLAN.md) bo'yicha; muddatlar taxminiy (bir dasturchi + Claude Code).

Belgilar: ✅ tayyor · 🔄 jarayonda · ⏳ navbatda · ❓ qaror kutilmoqda

## Umumiy ko'rinish

| Bosqich | Mazmuni | Backend | Frontend |
|---|---|---|---|
| 0. Poydevor | Docker, Django, 3 rol, OpenAPI | ✅ | ✅ |
| 1. MVP | Sozlamalar, lidlar, vazifa/izoh, uchrashuvlar, sayt/Meta, dashboard | ✅ | ✅ |
| 2. Sotuv | Telefoniya, Telegram, taqsimlash, eslatmalar, Excel import | ✅ | ✅ |
| 3. Qurilish | Shaxmatka, bron, sotuv, shartnoma, grafik, to'lovlar, qarzdorlik | ✅ | ✅ (rollar bo'yicha brauzer sinovi qoldi) |
| 4. Kengaytirish | Hisobotlar, SMS, Payme/Click, yagona chat | 🔄 (hisobotlar tayyor) | 🔄 (hisobotlar tayyor) |
| 5. Production | Server, xavfsizlik, zaxira, monitoring, CI | ⏳ | ⏳ |

## Yaqin navbat

### Universal CRM ([UNIVERSAL.md](UNIVERSAL.md))
- [x] Umumiy sotuv: kvartirasiz sotuv (nima sotildi + summa, katalogsiz — B11), shartnoma va hisoblar unda ham.
- [x] Ko'chmas mulk moduli yoqiladi/o'chiriladi. [ ] Uchrashuvlar, Shartnoma modullari.
- [x] Soha shablonlari (Ko'chmas mulk, O'quv markazi, Umumiy) — `apply_preset` buyrug'i. [ ] Sozlamalarda tanlash.
- [ ] Hisobotlar "nima sotildi" kesimida; nom va matnlar.

### TZ v2 (pishiriq kursi sotuvi)
- [x] 1. Lid kirishi: formada qat'iy +998 telefon, forma teglari, Telegram username, takror arizada izoh va vazifa.
- [x] 8 + 4–5 (o'zgardi, B9): tushum va sotuv **sotuv yozuvidan** — kvartirasiz sotuv; kunlik hisobot shunga o'tkazildi.
- [ ] 2. Botda "Ishni boshladim/tugatdim", ish grafigi, `/online`.
- [ ] 3, 6, 7. Avto-vazifa nazorati, ommaviy muddat, bot sotuvchi hisoboti, audit.

### A. Frontendni yakunlash — ✅
- [x] TZ bilan solishtirishdan keyin: izohga fayl/rasm/ovozli xabar, kartada «Fayllar» (izoh fayllari, shartnoma, cheklar),
      ro'yxatda ommaviy amallar (mas'ul, ofis menejeri, teg, etap, vazifa), lidlarni Excel'dan import (faqat ROP).
- [x] `frontend/BACKEND_TODO.md` jadvalidagi o'zgarishlarni frontendga olish (`36b4d79`).
- [x] Operator va ofis menejeri rollarida brauzerda sinov (sahifalar, teg, izoh, skript, bekor qilish so'rovi).
- [x] Lid kartasida qo'shimcha maydonlarni chizish va etapning majburiy maydonlarini o'tish oynasida so'rash (TODO #10).
- [x] Telefoniya UI: kartadan qo'ng'iroq, kiruvchi qo'ng'iroq oynasi (5 s, `calls/live`), "Qo'ng'iroqlar" sahifasi
      (filtr, yozuvni tinglash, javobsizga qayta qo'ng'iroq). Haqiqiy onlinePBX akkauntida tekshirish — productionda.
- **Tayyor sharti:** har rol o'z kunlik ishini faqat brauzerda bajara oladi; lint/build toza.

### B. Hisobotlar moduli (`reports`) — ✅ (dizayn tekshiruvi qoldi)
Hozir frontendda "Hisobotlar" sahifasi faqat xodimlar reytingini (`dashboard/staff`) ko'rsatadi.
- [x] Marketing: manba/kampaniya bo'yicha lid, sifatli lid, uchrashuv, sotuv; **lid narxi** — reklama xarajati jadvali
      (manba × oy × summa, ROP kiritadi).
- [x] Mijoz portreti: xona soni, byudjet, manba, qo'shimcha maydonlar bo'yicha taqsimot.
- [x] Yo'qotishlar: sabab × etap × xodim, davr bo'yicha.
- [x] Moliya: tushum, kutilgan, qarzdorlik yoshi (1–30, 31–60, 60+ kun), valyuta bo'yicha alohida.
- [x] KPI: xodim × davr, reja/fakt.
- [x] Sotuv prognozi: voronkadagi summa × etap konversiyasi.
- [x] Eksport: Excel va PDF (DejaVu shrifti, kirillcha ham). Eksport faqat ROP; har eksport jurnalga (`reports/exports`).
- [x] Frontend: "Hisobotlar" sahifasida 6 ta tab, Excel va PDF tugmalari, Marketing tabida "Reklama xarajati" oynasi.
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
- [x] gunicorn + nginx (bitta domen: frontend statik + `/api`), HTTPS (Let's Encrypt), `docker-compose.prod.yml`.
- [ ] Fayllar S3 turidagi saqlashga (pasport, chek, shartnoma, yozuv), shaxsiy fayllar faqat ruxsat bilan.
- [ ] Meta sahifa tokeni va pasport ma'lumotlarini shifrlash.
- [ ] ROP uchun 2FA. — [x] login urinishlarini cheklash (IP va login bo'yicha).
- [ ] Audit jurnali (kim nimani eksport qildi, ko'rdi, o'zgartirdi) — hozir faqat lid voqealari bor.
- [x] Kunlik baza zaxirasi + tiklash buyruqlari (lokal sinovda tekshirildi). [ ] Serverdan tashqariga ko'chirish.
- [ ] Sentry (xatolar), Celery navbat monitoringi. — [x] `/api/health/` (uptime uchun).
- [x] CI: GitHub Actions — ruff, pytest, migratsiya tekshiruvi, sxema tekshiruvi, frontend lint/build.
- [ ] onlinePBX va Meta'ni haqiqiy akkauntda bir marta tekshirish.
- **Tayyor sharti:** jamoa 1 hafta faqat shu tizimda ishlaydi (TZ MVP qabul sharti).

## Keyinroq (TZ'dan tashqari g'oyalar)

- [x] Bir nechta voronka (B12): almashtirgich, shablon/nusxa/bo'sh, jamoa, maydon bog'lash, voronkalar orasida ko'chirish.
- [x] «Sdelkalar» menyusi: voronkalar ro'yxati, sonlar va yaratish chap menyuda; «+ Lid» va Excel import tanlangan voronkaga.
- [x] Ish stoli va Hisobotlarda voronka tanlovi; «Barcha voronkalar» da voronkalar kesimi (etaplar qo'shilmaydi).
- [x] Voronkalar paneli chap menyu yonidan ochiladi (hover va bosish).
- [x] Integratsiya yo'nalishi: forma/Meta → voronka + kirish etapi + mas'ul (jamoa navbati yoki aniq xodim).
- [x] Google Sheets → forma manzili (Apps Script), ustunlarni moslash.
- [x] Yangi kompaniya: `deploy/new-company.sh` + `setup_company --soha` (alohida stack va baza, [MULTI_COMPANY.md](MULTI_COMPANY.md)).
- [x] Umumiy proksi (Caddy) — 22.12.2026 serverda yoqildi, [PROXY_PLAN.md](PROXY_PLAN.md). `uycrm.savdoapp.uz` ulandi.
- Mobil ilova yoki PWA (ofis menejeri uchun).
- Mijoz shaxsiy kabineti (to'lov grafigi, qarzdorlik).
- Sun'iy intellekt: qo'ng'iroq yozuvini matnga o'girish va xulosa.

## Ochiq savollar

To'liq ro'yxat: [DECISIONS.md](DECISIONS.md#ochiq-savollar).
