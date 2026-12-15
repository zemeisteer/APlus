# Xavfsizlik: CORE_RULES bo‘yicha qilingan ishlar

Branch: `claude/inspiring-cannon-3zm1lo`. `main`ga hech narsa yuborilmagan, merge, PR yoki deploy qilinmagan.

## Nima qilindi

1. **Maxfiy kalit (APP_SECRET).** Sayt endi `APP_SECRET`siz (yoki 32 belgidan qisqa, yoki `CHANGE_ME` kabi namunaviy qiymat bilan) ishga tushmaydi. Kodda standart kalit yo‘q. Eski `CODE_PEPPER` endi ishlatilmaydi.
2. **Email kodlari.** 3 daqiqa amal qiladi, faqat eng oxirgisi ishlaydi, kalit bilan HMAC qilinib saqlanadi, 5 ta xato urinishdan keyin yopiladi (urinish taqqoslashdan oldin, bir vaqtda kelgan so‘rovlarda ham to‘g‘ri sanaladi).
3. **Cookie.** Standart holatda faqat HTTPS orqali yuboriladi (Secure). `COOKIE_SECURE="false"` faqat kompyuterda sinash uchun.
4. **Sarlavhalar.** HSTS, CSP (asosiy qoidalar), COOP, nosniff, SAMEORIGIN qo‘shildi.
5. **So‘rov cheklovlari** bazada (barcha server jarayonlari uchun bitta hisob):
   - kirish: IP+hisob 5 / 15 daqiqa, IP 20, hisob 10;
   - ro‘yxatdan o‘tish, kod tekshirish 5 / 15 daqiqa;
   - kod yuborish 10 / 15 daqiqa (IP), email bo‘yicha 5 / soat;
   - ariza formasi 5 / 15 daqiqa;
   - AI 25 / 15 daqiqa (har bir xodim).
6. **Ariza formasini botlardan himoya.** Imzolangan vaqt belgisi (3 soniyadan tez yuborilsa saqlanmaydi), yashirin maydon, havolalar qabul qilinmaydi.
7. **Xodimlar seanslari.**
   - Panel ochiq turganda 12 soatlik seans o‘z-o‘zidan uzayadi.
   - “Hisobim” sahifasida kirilgan qurilmalar ro‘yxati (qurilma, IP, vaqt) va “Boshqa barcha qurilmalardan chiqish” tugmasi bor.
   - “Xodimlar” sahifasida “Hamma joydan chiqarish” tugmasi bor.
   - Har bir kirish audit jurnaliga IP va qurilma bilan yoziladi.
8. **2FA (ikki bosqichli kirish).**
   - Telefondagi ilova (Google Authenticator va boshqalar) kodi bilan ishlaydi.
   - Maxfiy kalit shifrlangan holda saqlanadi, bitta kodni ikki marta ishlatib bo‘lmaydi.
   - “Bu qurilmani 30 kun eslab qolish” tanlovi bor.
   - Email kodi orqali parolni tiklash 2FA ni chetlab o‘tmaydi.
   - Telefon yo‘qolsa, admin “Xodimlar” sahifasida 2FA ni o‘chira oladi. Serverda `npm run admin:reset-2fa -- --email …` buyrug‘i ham bor.
9. **Maxfiylik siyosati** `/uz/privacy` sahifasida, 3 tilda. Unda ishlatilayotgan xizmatlar sanab o‘tilgan: server va PostgreSQL, email (SMTP), Telegram, Click, Payme, Desmos, Anthropic. Sahifaga havola footerda va ariza formasida bor.
10. **Akkauntni o‘chirish.**
    - O‘quvchi “Kabinet → Akkaunt sozlamalari”da telefon va parolini qayta kiritib, akkauntini o‘zi o‘chira oladi.
    - Shaxsiy ma’lumotlar va natijalar o‘chadi.
    - To‘lovlar va arizalar markaz hisobi uchun qoladi, lekin o‘quvchiga bog‘lanmaydi.
11. **Rasmlar.** Har bir yuklangan rasm qayta kodlanadi (WebP). Ichidagi yashirin ma’lumot va joylashuv (GPS) o‘chadi.
12. **Zaxira nusxa.**
    - `npm run backup` buyrug‘i bazani shifrlaydi (GPG) va R2 ga yuklaydi.
    - `npm run backup:check` nusxani vaqtinchalik bazaga tiklab, jadvallardagi qatorlar sonini solishtiradi.
    - `pg_dump` versiyasi bazaning versiyasiga to‘g‘ri kelmasa, nusxa olinmaydi.
13. **Boshqa tuzatishlar.**
    - Demo ma’lumotlar production’da qo‘shilmaydi.
    - `db:reset` buyrug‘i serverdagi bazani o‘chirmaydi.
    - `.env*` fayllarining hammasi git’dan chiqarilgan.
    - Docker’dagi bazaga faqat shu kompyuterdan ulanish mumkin.
    - Kutubxonalardagi jiddiy (high) zaifliklar yopildi.
14. **CLAUDE.md** yaratildi: loyiha qoidalari va xavfsizlik shartlari.
15. **Testlar.**
    - Har bir tuzatish uchun test yozildi.
    - Doim tekshiriladiganlar: kirmagan odam admin sahifasini ochmaydi, boshqa o‘quvchining chekini ochmaydi, kalitsiz yoki noto‘g‘ri kalitli to‘lov so‘rovi rad etiladi, begona sayt so‘rov yubora olmaydi.
    - Natija: 45 e2e test, 42 unit test, TypeScript va build muvaffaqiyatli o‘tdi.

## Siz qilishingiz kerak bo‘lgan ishlar (deploy paytida)

1. **APP_SECRET.**
   - Serverda `openssl rand -hex 32` buyrug‘ini ishga tushiring.
   - Chiqqan qiymatni server muhit o‘zgaruvchisiga `APP_SECRET` nomi bilan qo‘ying.
   - Uni chatga yoki git’ga yozmang. Busiz sayt ishga tushmaydi.
2. **COOKIE_SECURE.** Serverda `COOKIE_SECURE="false"` bo‘lsa, uni olib tashlang. `CODE_PEPPER`ni ham olib tashlasa bo‘ladi.
3. **Bazani yangilang:** `npx prisma migrate deploy` (4 ta yangi migratsiya).
4. **IP manzil.** Sayt oldidagi proxy (nginx va boshqalar) haqiqiy IP manzilni uzatishi kerak. nginx uchun:
   ```
   proxy_set_header X-Real-IP $remote_addr;
   proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
   ```
5. **2FA ni yoqing.** Admin hisobingizda “Hisobim → 2FA ni yoqish” bosing, QR kodni telefondagi ilovada skanerlang va kodni kiriting.
6. **Zaxira nusxa** (to‘liq yo‘riqnoma: `docs/backups.md`):
   1. O‘z kompyuteringizda GPG kalit yarating. Yopiq kalitni xavfsiz joyda saqlang.
   2. Ochiq kalitni serverga import qiling.
   3. Cloudflare R2 da bucket va faqat shu bucketga ruxsatli token yarating.
   4. Server muhit o‘zgaruvchilarini qo‘ying: `BACKUP_GPG_RECIPIENT`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`.
   5. Bucketda “30 kundan keyin o‘chirish” qoidasini qo‘ying.
   6. Har kuni ishlashi uchun cron qatorini qo‘shing.
   7. Oyiga bir marta `npm run backup:check` bilan tekshiring.

## Tekshirilmagan yoki qilinmagan

- Haqiqiy R2 ga yuklash sinab ko‘rilmagan: faqat soxta server bilan tekshirildi (imzo yuborilishi ishladi). Birinchi `npm run backup`dan keyin R2 da fayl paydo bo‘lganini tekshiring.
- `npm audit`da 5 ta o‘rtacha (moderate) zaiflik qoldi: `exceljs` ichidagi `glob`. Bizning kodda u ishlatilmaydi, xavfi past.
- Oddiy select, sana va vaqt maydonlarini almashtirish kelishuvga ko‘ra keyinga qoldirildi.
- CORE_RULES §7.3 da “kichik tuzatishlar to‘g‘ridan-to‘g‘ri `main`ga” deyilgan, lekin sizning qoidangizga ko‘ra hamma ish shu branchda qoldi.
