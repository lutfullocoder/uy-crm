# Uy CRM — qarorlar jurnali

Har qaror: nima, nega, qachon. Yangi qaror qo'shilsa shu ro'yxat oxiriga yoziladi; bekor bo'lgani o'chirilmaydi,
"bekor qilindi" deb belgilanadi.

## Biznes qarorlari (buyurtmachi bilan kelishilgan)

| # | Sana | Qaror | Sabab / oqibat |
|---|---|---|---|
| B1 | 2026-12-08 | To'lov, grafik va qarz **shartnoma valyutasida** yuradi; kurs bo'yicha qayta hisob yo'q | Oddiy va tushunarli; `exchange_rate` faqat ma'lumot uchun saqlanadi |
| B2 | 2026-12-08 | Ish vaqtidan tashqari kelgan lid navbatda turadi, ertalab **navbat bilan** (round-robin) taqsimlanadi | Kechasi tushgan lidlar bir operatorga yig'ilmasin |
| B3 | 2026-12-08 | ~~**Bitta voronka**: operator etaplaridan keyin ofis etaplari~~ — **bekor qilindi 2026-12-17, B12 ga qarang** | Hisobot va o'tish qoidalari sodda |
| B4 | 2026-12-08 | Shaxmatka va bron **MVP'ga** olinadi | Ofis menejerining asosiy ish quroli; MVP ~2 haftaga uzaydi |
| B5 | 2026-12-08 | Asosiy tugma rangi `#2671D9` (hover `#1D5FBF`), TZ'dagi `#2F80ED` o'rniga | Oq matn kontrasti 3.87 → 4.72 (WCAG AA) |
| B6 | 2026-12-09 | Shartnomani bekor qilish = **sotuvni bekor qilish** (ofis menejeri so'raydi, ROP tasdiqlaydi) | Kvartira holati va shartnoma bir-biridan ajralib qolmasin |
| B7 | 2026-12-09 | Teg yaratish hamma xodimga ochiq; tahrirlash va o'chirish — ROP | Lid kartasidan tez belgi qo'yish (TZ 12) |
| B8 | 2026-12-15 | **Universal CRM:** bitta tizim istalgan sotuv bo'limiga sozlamalar orqali moslashadi (uy, kurs va boshqalar). Uyga oid kod o'chirilmaydi, modul sifatida qoladi | [UNIVERSAL.md](UNIVERSAL.md) |
| B9 | 2026-12-15 | **Pul sotuv yozuvidan (`Sale`) hisoblanadi**: kvartira yoki kvartirasiz sotuv (kurs, xizmat). Ish stoli, reyting, KPI va kunlik hisobotdagi "Tushum" — bekor qilinmagan sotuvlar narxi; kunlik hisobotda alohida — shu kuni tasdiqlangan to'lovlar (usuli bilan). TZ v2 dagi karta maydonlari (`paid_amount`, `pay_method`) endi tushumga kirmaydi | Bitta ta'rif hamma joyda; shartnoma, bo'lib to'lash va qarzdorlar ishlaydi |
| B11 | 2026-12-15 | **Mahsulot katalogi yo'q:** kvartirasiz sotuvda nima sotilgani matnda yoziladi, summa va valyuta qo'lda; chegirma hisoblanmaydi | Buyurtmachi: ro'yxat yuritish kerak emas. Oqibat: kurs bo'yicha hisobot matnga bog'liq (yozilishi bir xil bo'lishi kerak) |
| B12 | 2026-12-17 | **Bir nechta voronka:** kompaniya ichida sotuv yo'nalishlari (shablondan, nusxadan yoki bo'sh). Har voronkaning jamoasi (bo'sh — hamma operator) va o'z maydonlari (bog'lanmagan maydon — hammada). Lidni boshqa voronkaga faqat ROP ko'chiradi. Qaytgan raqam eski voronkasida qoladi | Buyurtmachi: bir kompaniyada bir nechta bo'lim. Har xil soha (uy, kurs) — alohida kompaniya, alohida server va baza |
| B10 | 2026-12-15 | Telegram botga faqat ROP'ning kunlik hisoboti ketadi; qolgan xabarlar faqat tizim ichida | Buyurtmachi talabi (`automation.TELEGRAM_KINDS`) |
| B13 | 2026-12-17 | **Formada telefon rad etilmaydi:** chet el raqami (`+` va 10–15 raqam) qabul qilinadi, tanilmagani kiritilgandek saqlanib "Raqamni tekshiring" tegi bilan tushadi; TZ v2, 1.2 dagi "faqat +998" bekor | "Sotuv reels" jadvalida 368 arizadan 180 tasi rad etilgan edi (125 tasi chet eldagi mijozlar). Oqibat: noto'g'ri raqamli lid operatorga ham tushadi, teg bo'yicha ajratiladi |
| B14 | 2026-12-21 | **Har kompaniya — alohida stack (alohida baza, Redis, fayllar, maxfiy kalit), hammasi bitta serverda**, umumiy Caddy orqali. savdoapp'dagidek bitta baza + `tenant_id` + RLS yo'li tanlanmadi | Reja 5 tagacha kompaniya: alohida baza eng mustahkam ajratish, kod o'zgarmaydi. Narxi — har kompaniyaga ~500 MB RAM: 2 GB serverga 2 ta, 3-kompaniyadan oldin 4 GB ga ko'tarish kerak. O'nlab kompaniya (obuna bilan) rejalashtirilsa — bitta bazali ko'p-tenantga o'tish alohida loyiha |

## Texnik qarorlar

| # | Qaror | Sabab |
|---|---|---|
| T1 | Backend Django + DRF (FastAPI emas) | Tayyor auth, admin, migratsiya, ruxsatlar |
| T2 | Qo'shimcha maydon qiymatlari `Lead.custom_data` JSONB (EAV emas) | 10 000 lidda filtr tez (o'lchangan: < 70 ms) |
| T3 | Etap, sabab, manba, teg — bazada; kodda faqat `kind` | ROP dasturchisiz o'zgartiradi (TZ 3.6) |
| T4 | Sozlamalarda soft delete | Tarix va hisobotlar buzilmaydi |
| T5 | Ruxsat va ko'rinish faqat serverda (`visible_*`) | Frontendni chetlab o'tib bo'lmasin |
| T6 | Poyga holatlari baza darajasida (qisman unique, exclusion constraint, qator qulfi) | Ilova tekshiruvi parallel so'rovda yetmaydi |
| T7 | Modullar aloqasi hook registri orqali (`EVENT_HOOKS`, `INTAKE_HOOKS`) | `crm` boshqa app'larga bog'lanmaydi, aylana import yo'q |
| T8 | Lid holati so'rovda hisoblanadi (saqlanmaydi) | Vaqtga bog'liq ("eski" N kundan keyin) — saqlansa eskiradi |
| T9 | OpenAPI sxema = frontend tiplari manbai; sxema ogohlantirishsiz bo'lishi shart | Frontend va backend kelishuvi avtomatik tekshiriladi |
| T10 | Frontend: React + Vite SPA (Next.js emas) | Ichki tizim, SSR kerak emas, deploy oddiy |
| T11 | Backendda CORS yo'q; dev'da Vite proxy, prod'da nginx bitta domen | Hujum yuzasi kichik; faqat sayt formasi endpointi ochiq |
| T12 | Word shablon uchun o'z docx generatori (tashqi kutubxonasiz) | `{{belgi}}` Word'da bo'laklarga bo'linsa ham to'g'ri almashadi; bog'liqlik kam |
| T13 | To'lov grafigi oylari **boshlang'ich sanadan** hisoblanadi (oldingi oydan emas) | 31-yanvar → 28-fevral → 31-mart (siljimaydi) |
| T14 | Tashqi API'ga so'rovlar faqat Celery'da; testlarda bloklangan | API sekin/ishlamasa foydalanuvchi so'rovi to'xtamaydi |
| T15 | Ish tartibi: hammasi `main`ga, branch'siz; har modul alohida commit | Buyurtmachi talabi |
| T16 | Dizayn qarorlari faqat `ui-ux-designer` agenti orqali `frontend/DESIGN.md` ga | Bitta manba, tasodifiy uslub aralashmasin |
| T17 | Hisobotlar dashboard'ning `Scope` va blok funksiyalarini qayta ishlatadi | Bir xil ko'rsatkich ikki joyda turlicha hisoblanmasin |
| T18 | Hisobotlarda valyutalar qo'shilmaydi, har summa `{valyuta: summa}` (Q5 hal bo'lguncha) | B1 bilan bir xil; kurs tanlovi buyurtmachi qarori |
| T19 | Reklama xarajati qo'lda, oylik (`reports/ad-spend`); qisman oy kunlar ulushida (Q6 hal bo'lguncha) | Meta Ads API'siz ham lid narxi hisoblanadi; API keyin shu jadvalga yozishi mumkin |
| T20 | Hisobotlar va eksport faqat ROP; har eksport `ExportLog` ga | Kompaniya bo'yicha moliya va marketing ma'lumoti; kim nimani olib ketganini bilish |
| T21 | Ofis kartochkasi maydoni «har doim majburiy» bo'la olmaydi; etapda majburiy bo'lishi mumkin (u holda bu etapga faqat ofis menejeri yoki ROP o'tkazadi, operatorga shu haqda aniq xato) | Operator ofis maydonini ko'rmaydi va to'ldira olmaydi; etaplarda rol bog'lanishi yo'q, shuning uchun to'liq taqiq ofis bosqichidagi zarur holatni ham yopib qo'yardi |
| T22 | Mijoz kartochkasi TZ'sidan (kurs loyihasi namunasi) faqat umumiy qismlar olindi; kursga xos etap/maydonlar kodga yozilmadi. Maydon ruxsati har maydon uchun (`access`), sukut — bo'lim bo'yicha (avvalgi xatti-harakat). Lidni o'chirish endi ROP'ga ruxsat (avval umuman yo'q edi), lekin bron/sotuv/shartnomali lid o'chirilmaydi | Kartochka TZ talabi; sukut eski qoidani saqlaydi, pul tarixi yo'qolmaydi. Birlashtirish boshqa modullarni import qilmasdan `Lead` ga bog'langan hamma FK'ni ko'chiradi |

## Ochiq savollar

| # | Savol | Kimga | Nimaga ta'sir qiladi |
|---|---|---|---|
| Q1 | Server qayerda bo'ladi (shaxsiy ma'lumotlar qonuni)? | Yurist / buyurtmachi | Production |
| Q2 | Chat: mijoz yozishmalari (Telegram/Instagram) yoki xodimlar ichki chati? | Buyurtmachi | ROADMAP E |
| Q3 | SMS provayderi: Eskiz yoki Play Mobile? | Buyurtmachi | ROADMAP C |
| Q4 | Payme/Click orqali kelgan to'lov avtomatik tasdiqlanadimi yoki ROP tasdig'i kerakmi? | Buyurtmachi | ROADMAP D |
| Q5 | Hisobotlarda turli valyutadagi summalarni qaysi kurs bilan jamlash (kun kursi yoki to'lov kuni kursi)? Hozircha qo'shilmaydi (T18) | Buyurtmachi / buxgalteriya | Hisobotlar |
| Q6 | Reklama xarajati qanday kiritiladi (qo'lda oylik yoki Meta Ads API)? Hozircha qo'lda (T19) | Marketing | Lid narxi hisoboti |
| Q7 | Eski bazadan (Excel/boshqa CRM) lidlarni ko'chirish kerakmi? | Buyurtmachi | Ishga tushirish |
