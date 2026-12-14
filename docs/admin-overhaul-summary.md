# Admin panelni yangilash — qisqa hisobot

Branch: `claude/inspiring-cannon-3zm1lo`. Hech narsa `main`ga yuborilmagan, merge, PR yoki deploy qilinmagan.

## Tekshiruvlar

- `npm run build` — muvaffaqiyatli.
- Vitest: 28/28 test o‘tdi (yangilari: import qoidalari, AI yordamchisi soxta client bilan).
- Playwright: 31/31 test o‘tdi. Ular orasida 5 ta yangi test bor:
  - Menejer huquqlari.
  - Qo‘lda ariza qo‘shish va kanbanda sudrash.
  - CSV import xatolari.
  - AI qoralamalarini tasdiqlash.
  - Bank filtri.
- Telefon (390px) va kompyuter (1440px) kengligida 14 ta admin sahifa tekshirildi: gorizontal scroll yo‘q. Skrinshotlar `docs/screenshots/` papkasida.

## Bandlar bo‘yicha

1. **Alohida admin qobig‘i** — chap menyu (bo‘limlarga ajratilgan), saytdan alohida layout. Telefonda menyu yon tomondan ochiladi.
2. **Yuqori panel** — ism, email, rol belgisi, til almashtirgich (UZ/EN/RU), chiqish tugmasi.
3. **Hisob sahifasi** — ism va emailni o‘zgartirish, parolni almashtirish, oxirgi va oldingi kirish vaqti (Toshkent vaqti), ruxsatlar ro‘yxati.
4. **Selectlar va sana/vaqt** — barcha selectlar bir xil uslubda. Sana va vaqt uchun alohida maydonlar (to‘lovlar, guruhlar, kurslar).
5. **Arizalar**:
   - qo‘lda qo‘shish, manbasi bilan: telefon / Instagram / Telegram / ofisga kelgan / sayt / boshqa;
   - manba bo‘yicha filtr;
   - jadval telefonda kartalarga aylanadi, gorizontal scroll yo‘q.
6. **CSV va XLSX** — to‘lovlar, o‘quvchilar va arizalar uchun:
   - eksport, joriy filtrlar bilan;
   - import 4 qadamda: fayl → ustunlarni moslash → oldindan ko‘rish → tekshirish.
   - Xatolar har bir qator uchun ko‘rsatiladi. Faqat to‘g‘ri qatorlar import qilinadi.
   - Yangi o‘quvchilarning vaqtinchalik parollari CSV fayl sifatida yuklab olinadi.
7. **Naqd to‘lov formasi**:
   - guruh filtri va qidiruvli o‘quvchi tanlash;
   - guruh tanlansa, kurs o‘zi qo‘yiladi;
   - summa narx × oylar bo‘yicha hisoblanadi.
8. **O‘quvchilar**:
   - to‘liq forma: ism, telefon, ota-ona telefoni, maktab, sinf, guruhlar (bir nechta), boshlang‘ich ball, maqsad ball, izoh;
   - qidiruv va guruh filtri.
9. **Guruhlar** — hafta kunlari belgilanadi, vaqt alohida tanlanadi. Jadval “Du/Chor/Ju 17:00” ko‘rinishida chiqadi. A’zo qo‘shish qidiruvli ro‘yxat orqali.
10. **Kurs va guruh farqi**:
    - kurslar va guruhlar sahifasida tushuntirish bor;
    - kurs sahifasida shu kursning guruhlari ro‘yxati va “Shu kurs uchun guruh ochish” tugmasi bor.
11. **Bir tilda kiritish va “Tarjima qilish”**:
    - qayerda: kurs nomi va tavsifi, test nomi, savol izohi, sozlamalardagi manzil, e’lon va to‘lov izohi;
    - qanday: matn bitta tilda yoziladi, qolgan ikkitasi yig‘ma bo‘limda turadi va qo‘lda tahrirlanadi;
    - “Barcha maydonlarni tarjima qilish” tugmasi ham bor.
12. **AI bilan test savollari**:
    - mavzu, bo‘lim, qiyinlik va soni bo‘yicha yaratish;
    - PDF dan savollarni ajratib olish (20 MB gacha).
    - Natijalar QORALAMA bo‘lib saqlanadi. Ular testlarga ham, mashqlarga ham tushmaydi, admin tasdiqlamaguncha.
    - Kalit bo‘lmasa, tugma o‘chiq turadi va sababini ko‘rsatadi. Qolgan hamma narsa ishlayveradi.
13. **Savollar banki**:
    - har bir savolda qiyinlik va mavzu bor (mavzu endi majburiy);
    - filtrlar: bo‘lim, qiyinlik, mavzu, qoralamalar, arxiv;
    - bo‘lim × qiyinlik jadvali bor.
    - Test formasida: “Savollar bankidan (qiyinlik va mavzu filtri bilan)” yoki “Qo‘lda tanlangan”. Test uchun mavjud savollar soni jonli ko‘rinadi.
    - Moslashuvchan 2-modul qanday ishlashi tushuntirilgan. Qiyin yoki oson savollar kam bo‘lsa, ogohlantirish chiqadi.
14. **O‘qituvchilar** — kartalar ko‘rinishida, tahrirlash oynasi bilan (rasm, ism, fan, tajriba, SAT ball, o‘quvchilar soni).
15. **Xodimlar**:
    - qo‘shish formasi;
    - uchta rol: Administrator, O‘qituvchi va yangi Menejer.
    - Menejer faqat arizalar, o‘quvchilar, to‘lovlar va guruhlarni ko‘radi. Bu serverda tekshiriladi: boshqa sahifalar 404 beradi, amallar rad etiladi.
    - Rol tanlash qirqilib qolmaydi.
16. **Sozlamalar** — tablar: Umumiy, Aloqa, E’lon, Brend, To‘lovlar, Integratsiyalar. Bitta “Saqlash” tugmasi hammasini saqlaydi.
17. **Hisob sahifasi** — ikki ustunli tartib, shaxsiy karta va ruxsatlar.

Qo‘shimcha:

- arizalar uchun kanban, sudrab o‘tkazish bilan (telefonda holatni ro‘yxatdan tanlash mumkin);
- o‘chirishdan oldin tasdiqlash oynasi;
- saqlangandan keyin bildirishnoma (toast);
- telefonda yig‘iladigan menyu.

## Qabul qilingan qarorlar

- **Branch.** Tizim boshqa branchni (`claude/brave-johnson-7nncl3`) taklif qildi. Siz aytgan `claude/inspiring-cannon-3zm1lo` ishlatildi.
- **Menejer roli** guruhlarni ham boshqaradi (guruh ochish, a’zo qo‘shish), lekin kurslar, testlar, sozlamalar va xodimlarga kira olmaydi.
- **Kurs nomi** endi istalgan bitta tilda kiritilsa yetadi. Bo‘sh qolgan tillar to‘ldirilgan tildan nusxa oladi (avval o‘zbekcha majburiy edi).
- **AI qoralamalari:**
  - izohlar inglizcha yoziladi;
  - o‘zbekcha va ruscha izohni savolni tahrirlashda “Tarjima qilish” bilan qo‘shish mumkin;
  - “Saqlash + Tasdiqlash” tugmasi savolni bankka o‘tkazadi.
- **Bank bo‘yicha testlar** faqat tasdiqlangan va faol savollarni oladi. Qo‘lda tanlangan ro‘yxatdagi qoralamalar ham hisobga olinmaydi.
- **Import cheklovlari:** fayl 5 MB gacha, 5000 qatorgacha. To‘lovlar “to‘langan” holatida import qilinadi, usuli fayldan olinadi (bo‘lmasa — naqd).
- **Sana va vaqt** brauzerning o‘z maydonlaridan foydalanadi. Ishonchli va telefonda qulay, lekin ko‘rinishi brauzer tiliga bog‘liq (masalan, ingliz tilidagi brauzerda “03:00 PM”).
- **Selectlar** brauzerning o‘z selecti, lekin bir xil uslubda.
- **Ma’lumotlar bazasi.** Yangi migratsiya `20261214120000_admin_overhaul` qo‘shildi, eskilari o‘zgartirilmagan. Demo ma’lumotlarga quyidagilar qo‘shildi:
  - menejer akkaunti: `manager@example.com` / `demo-manager-1`;
  - o‘quvchilarning yangi maydonlari;
  - turli manbali arizalar;
  - 2 ta AI qoralama savol.

## Yangi muhit o‘zgaruvchilari (server, `.env.example` da yozilgan)

- `ANTHROPIC_API_KEY` — tarjima va AI savollar uchun. Bo‘lmasa, bu funksiyalar o‘chiq turadi.
- `AI_MODEL` — ixtiyoriy, standart qiymati `claude-opus-5-5`.

Kalit faqat serverda ishlatiladi, brauzerga yuborilmaydi.

Deploy paytida yangi migratsiyani qo‘llash kerak: `npx prisma migrate deploy`.

## Bajarilmagan yoki tekshirilmagan

- **PDF va Word fayllardan import** (o‘quvchilar, to‘lovlar, arizalar uchun) — kelishilganidek, bu ish doirasidan tashqarida. Faqat CSV va XLSX. PDF faqat AI orqali savollar uchun.
- **AI haqiqiy API bilan sinalmagan**, chunki bu muhitda kalit yo‘q. Unit testlar soxta client bilan o‘tadi. Kalit qo‘yilgach, bir marta tarjima, savol yaratish va PDF ajratishni qo‘lda sinab ko‘rish tavsiya etiladi.
- **AI xarajati.** AI so‘rovlari pullik. Bitta PDF yoki 20 ta savol yaratish bir necha daqiqa davom etishi mumkin.
- **“Sayt kontenti” sahifasi** (o‘qituvchilar, natijalar)da ko‘p tilli maydonlar yo‘q, shuning uchun u yerda tarjima tugmasi kerak bo‘lmadi.
- **Brauzerlar.** Faqat Chromium (headless) da tekshirildi. Safari va haqiqiy telefonlarda alohida ko‘rib chiqish foydali.
