# Universal sotuv CRM: istalgan sotuv bo'limiga moslashadigan tizim

Sana: 15.12.2026. Holat: **umumiy sotuv, Ko'chmas mulk moduli va soha shablonlari tayyor**; mahsulot katalogi qilinib, keyin buyurtmachi qarori bilan olib tashlandi (B11).

## Maqsad (buyurtmachi)

Bitta CRM har qanday sotuv bo'limiga moslashsin: uy, kurs va boshqa sohalar. Soha kodda emas, sozlamalarda belgilanadi.

## Hozirgi holat

Tizimning ~80% allaqachon universal:

- lidlar, voronka va etaplar;
- etap shartlari;
- qo'shimcha maydonlar;
- vazifalar, qo'ng'iroqlar va uchrashuvlar;
- taqsimlash;
- xabarlar;
- integratsiyalar (sayt formasi, Meta, onlinePBX, Telegram);
- shartnoma, bo'lib to'lash va to'lovlar.

Qolgan qismi uy sotishga **qattiq bog'langan**:

1. **Sotuv kvartirasiz bo'lmaydi.** `realty.Sale.apartment` majburiy maydon, shartnoma ham faqat shu sotuvdan yaratiladi. Quyidagilar `Sale` dan hisoblanadi:
   - Ish stoli: "Sotuv", "Tushum", "sotilgan m²";
   - xodimlar reytingi;
   - KPI va reja/fakt.
2. **Bron, shaxmatka va kvartira paneli** hamma uchun ko'rinadi.
3. **Boshlang'ich to'plam** (`seed_defaults`) faqat uy uchun: etaplar, maydonlar, sabablar va vazifa turlari.
4. **Matnlar:** "Kvartira", "Obyektga olib borish", "Uy CRM".

## Yechim: yadro + modullar + soha shablonlari

### A. Umumiy sotuv (yadro)

> B11: katalog qilinmadi — sotuvda `title` (nima sotildi) matni. Quyidagi katalog rejasi tarix uchun.

- Yangi **Mahsulot / xizmat** katalogi: nomi, narxi, valyutasi, faolmi.
  - Kurs uchun bu kurslar: "IELTS 3 oy".
  - Uy uchun bu kvartira turlari yoki loyihalar.
- **`Sale` umumiylashadi**, unda ikki maydon bo'ladi:
  - `product` (mahsulot);
  - `apartment` (faqat Ko'chmas mulk moduli yoqilgan bo'lsa, ixtiyoriy).
- Shartnoma, bo'lib to'lash va to'lovlar istalgan sotuvdan ishlaydi.
- Ish stoli, reyting va KPI qayta yozilmaydi, chunki ular baribir `Sale` ni o'qiydi.
- Baza tuzilmasi o'zgaradi (migratsiya):
  - avval `db-architect` agenti tekshiradi;
  - mavjud kvartira sotuvlari saqlanadi.

### B. Yoqiladigan modullar (Sozlamalar → Modullar)

| Modul | Nima beradi | Uy | Kurs |
|---|---|---|---|
| Ko'chmas mulk | shaxmatka, kvartira tanlash, bron, sotilgan m² | ✓ | — |
| Uchrashuvlar | ofisga kelish, sinov darsi, ofis menejeri kalendari | ✓ | ✓ |
| Shartnoma va bo'lib to'lash | shartnoma shabloni, to'lov jadvali, qarzdorlar | ✓ | ✓ |

Modul o'chirilsa uning menyusi, tugmalari va Ish stolidagi plitkalari yashiriladi. Ma'lumoti o'chmaydi, server esa uning API'sini yopadi.

### C. Soha shablonlari

Shablon tanlanganda quyidagilar bir martada yaratiladi:

- etaplar;
- maydonlar;
- sabablar ro'yxati;
- vazifa turlari va teglar;
- yoqilgan modullar.

| Shablon | Etaplar (qisqa) |
|---|---|
| Ko'chmas mulk | … Uchrashuv → Ofisga keldi → Bron → Kutilmoqda → Sotib oldi |
| O'quv markazi | … Sinov darsi belgilandi → Sinov darsiga keldi → To'lov kutilmoqda → To'ladi |
| Umumiy (xizmat/savdo) | … Taklif yuborildi → Kelishuv → To'ladi |

Shablonni ishlatishning ikki yo'li:

- **Yangi kompaniya:** ROP birinchi kirishda shablonni tanlaydi.
- **Mavjud kompaniya:** buyruq bilan yoki Sozlamalardan qo'llanadi.
  - Faqat yangi narsalar qo'shiladi, eskisi nofaol qilinadi.
  - Lidlarga tegilmaydi.
  - Avval `--dry-run` bilan nima o'zgarishi ko'rsatiladi.

### D. Matnlar va nom

- **Ilova nomi:** "Uy CRM" o'rniga umumiy nom, kompaniya nomi esa Sozlamalardan olinadi.
- **Matnlar:** kodda yozilgan uyga oid so'zlar ("kvartira" va boshqalar) faqat Ko'chmas mulk modulida qoladi.

## Bosqichlar (har biri alohida commit, tekshiruv bilan)

| # | Ish | Sxema | Hajm |
|---|---|---|---|
| 1 | ✅ Ko'chmas mulk moduli (`realty_enabled`, Sozlamalar → Umumiy): o'chiq bo'lsa bron va kvartira sotuvi serverda rad etiladi, UI'da yashiriladi. Uchrashuv va Shartnoma modullari — navbatda | ha (bitta maydon) | kichik |
| 2 | ✅ Umumiy `Sale`: kvartira yoki «nima sotildi» matni (katalog yo'q, B11); lid kartasida va etap oynasida | ha | o'rta |
| 3 | ✅ Shartnoma va bo'lib to'lash kvartirasiz sotuvdan (backend va testlar; UI'da brauzerda sinalmagan) | yo'q | o'rta |
| 4 | ✅ Soha shablonlari: `apply_preset uy|kurs|umumiy [--dry-run]` (`configurator/presets.py`). Sozlamalarda tanlash — navbatda | yo'q | o'rta |
| 5 | Hisobotlar «nima sotildi» kesimida; Ish stoli plitkalari moduldan | yo'q | kichik |
| 6 | Nom va matnlar, hujjatlar (README, ARCHITECTURE, DECISIONS) | yo'q | kichik |

Shundan keyin redizayn qolgan sahifalar bilan davom etadi.

## Hal qilinishi kerak (buyurtmachi)

1. **Bitta o'rnatish nechta kompaniyaga xizmat qiladi?**
   - **Har kompaniyaga alohida server yoki baza.** Bu reja shunga mo'ljallangan, hozirgi tuzilma ham shunday.
   - **Bitta tizimda ko'p kompaniya (SaaS).** Har jadvalga `company` qo'shiladi, ro'yxatdan o'tish va obuna kerak bo'ladi. Bu ancha katta ish, alohida loyiha sifatida qilinadi.
2. Ilovaning yangi nomi.

## Ziddiyat: TZ v2 dagi to'lov maydonlari

[ROADMAP](ROADMAP.md) dagi TZ v2 da (pishiriq kursi) boshqa qaror bor:

- to'lov lid kartasidagi maydonlarda turadi (`paid_amount`, `pay_method`, `pay_date`, `remaining_amount`);
- kunlik hisobotdagi tushum allaqachon `cf:paid_amount` dan hisoblanadi;
- Ish stoli raqamlarini ham shu maydonlardan hisoblash navbatda turgan edi.

Endi pulni hisoblashning ikki yo'li bor:

- **Sotuv yozuvi** (`Sale`): nima sotildi, narx, shartnoma, bo'lib to'lash va to'lovni tasdiqlash. Ish stoli va reyting shundan hisoblaydi.
- **Karta maydonlari:** kunlik hisobot shulardan hisoblaydi.

Buyurtmachi bittasini tanlashi kerak:

1. **Sotuv yozuvi.** Universal yo'l, shartnoma va qarzdorlar bilan; karta maydonlari ma'lumot uchun qoladi.
2. **Karta maydonlari.** Oddiyroq, lekin shartnoma va bo'lib to'lash bo'lmaydi.
