import type { Locale } from "./index";

/**
 * Privacy policy text. It must list the services the site really uses: when one is added or removed
 * (hosting, email, Telegram, Click, Payme, Desmos, Anthropic), update all three languages and UPDATED.
 */
export const PRIVACY_UPDATED = "2026-12-15";

type Section = { h: string; p?: string[]; li?: string[] };

export const PRIVACY: Record<Locale, { title: string; lead: string; updated: string; sections: Section[] }> = {
  uz: {
    title: "Maxfiylik siyosati",
    lead: "Bu sahifa sayt va kabinet qanday ma’lumot yig‘ishini, uni nima uchun va kim bilan ishlatishini tushuntiradi.",
    updated: "Yangilangan sana",
    sections: [
      { h: "Qanday ma’lumot yig‘amiz", li: [
        "Ariza: ism, telefon, sinf, qulay vaqt, kurs va izoh.",
        "Kabinet: ism, telefon, parol (faqat shifrlangan xesh holida), ixtiyoriy email, maqsad ball, test natijalari, mashqlar va faollik kunlari.",
        "Xodimlar to‘ldiradigan profil: ota-ona telefoni, maktab, sinf, boshlang‘ich ball, izohlar, guruhlar.",
        "To‘lovlar: summa, usul, sana, chek rasmi (rasm qayta kodlanadi, ichidagi joylashuv kabi ma’lumotlar o‘chiriladi).",
        "Xavfsizlik uchun: IP manzil va brauzer turi (kirishlarni cheklash, xodimlar uchun kirish tarixi).",
      ] },
      { h: "Nima uchun", li: [
        "Arizangizga javob berish va darslarni tashkil qilish.",
        "Kabinet, testlar va natijalarni ko‘rsatish.",
        "To‘lovlarni qabul qilish va hisobini yuritish.",
        "Saytni buzib kirish va spamdan himoya qilish.",
      ] },
      { h: "Qaysi xizmatlardan foydalanamiz", li: [
        "Server va PostgreSQL ma’lumotlar bazasi — sayt va barcha ma’lumotlar shu yerda saqlanadi.",
        "Email xizmati (SMTP) — emailingizga tasdiqlash va parolni tiklash kodlarini yuborish uchun.",
        "Telegram — xodimlarga yangi ariza (ism, telefon, kurs) va to‘lov haqida xabar berish uchun.",
        "Click va Payme — onlayn to‘lovni tanlasangiz: ularga buyurtma raqami va summa yuboriladi. Karta ma’lumotlarini faqat ular ko‘radi, biz ko‘rmaymiz.",
        "Desmos — testlardagi grafik kalkulyator desmos.com dan yuklanadi; brauzeringiz unga ulanadi.",
        "Anthropic (Claude AI) — faqat xodimlar sayt matnlarini tarjima qilish va mashq savollari loyihasini tayyorlash uchun ishlatadi. O‘quvchilarning shaxsiy ma’lumotlari yuborilmaydi.",
      ] },
      { h: "Cookie fayllar", p: ["Faqat zarur cookie’lar: til tanlovi, kabinetga kirish (30 kun), xodimlar kirishi (12 soat, panel ochiq turganda uzaytiriladi) va xodimlar 2FA qurilmasini eslab qolish (30 kun). Reklama yoki kuzatuv (analytics) cookie’lari yo‘q."] },
      { h: "Qancha saqlaymiz", li: [
        "Kabinet — uni o‘chirmaguningizcha.",
        "Arizalar va to‘lovlar — markazning hisob yozuvlari sifatida saqlanadi.",
        "Email kodlari 3 daqiqa amal qiladi; xavfsizlik hisoblagichlari bir necha daqiqadan bir soatgacha saqlanadi.",
      ] },
      { h: "Sizning huquqlaringiz", p: [
        "Ma’lumotlaringizni ko‘rish yoki tuzatish uchun markazga murojaat qiling.",
        "Akkauntni o‘zingiz o‘chirishingiz mumkin: Kabinet → Akkaunt sozlamalari → “Akkauntni o‘chirish”. Shaxsiy ma’lumotlar va natijalar o‘chiriladi; to‘lovlar va arizalar sizga bog‘lanmagan holda hisob uchun qoladi.",
      ] },
      { h: "Bog‘lanish", p: ["Savollar bo‘lsa, quyidagi telefon orqali bog‘laning."] },
    ],
  },
  en: {
    title: "Privacy policy",
    lead: "This page explains what the site and the student cabinet collect, why, and who else handles it.",
    updated: "Last updated",
    sections: [
      { h: "What we collect", li: [
        "Applications: name, phone, grade, preferred time, course and note.",
        "Cabinet: name, phone, password (stored only as a one-way hash), optional email, target score, test results, practice answers and active days.",
        "Profile filled in by staff: parent's phone, school, grade, placement score, notes, groups.",
        "Payments: amount, method, date, receipt picture (re-encoded, so hidden data such as location is removed).",
        "For security: IP address and browser type (limits on sign-in attempts, sign-in history for staff).",
      ] },
      { h: "Why", li: [
        "To answer your application and organise classes.",
        "To show the cabinet, tests and results.",
        "To take payments and keep the accounts.",
        "To protect the site from break-ins and spam.",
      ] },
      { h: "Services we use", li: [
        "A server with a PostgreSQL database: the site and all data live there.",
        "An email service (SMTP): sends confirmation and password-reset codes to your email.",
        "Telegram: tells staff about a new application (name, phone, course) and about payments.",
        "Click and Payme: if you choose to pay online, they receive the order number and amount. Only they see your card details; we never do.",
        "Desmos: the graphing calculator in tests loads from desmos.com, so your browser connects to it.",
        "Anthropic (Claude AI): used only by staff to translate site texts and draft practice questions. No student personal data is sent.",
      ] },
      { h: "Cookies", p: ["Only the necessary ones: language choice, cabinet sign-in (30 days), staff sign-in (12 hours, extended while the panel is open) and staff 2FA remembered device (30 days). No advertising or analytics cookies."] },
      { h: "How long we keep it", li: [
        "Cabinet: until you delete it.",
        "Applications and payments: kept as the centre's accounting records.",
        "Email codes work for 3 minutes; security counters are kept from a few minutes to an hour.",
      ] },
      { h: "Your rights", p: [
        "Ask the centre to see or correct your data.",
        "You can delete your account yourself: Cabinet → Account settings → “Delete my account”. Personal data and results are erased; payments and applications stay in the records, no longer linked to you.",
      ] },
      { h: "Contact", p: ["Questions? Call the number below."] },
    ],
  },
  ru: {
    title: "Политика конфиденциальности",
    lead: "Здесь описано, какие данные собирают сайт и кабинет ученика, зачем и кто ещё их обрабатывает.",
    updated: "Обновлено",
    sections: [
      { h: "Какие данные мы собираем", li: [
        "Заявка: имя, телефон, класс, удобное время, курс и комментарий.",
        "Кабинет: имя, телефон, пароль (только в виде необратимого хеша), email по желанию, целевой балл, результаты тестов, ответы в практике и дни активности.",
        "Профиль, который заполняют сотрудники: телефон родителя, школа, класс, начальный балл, заметки, группы.",
        "Платежи: сумма, способ, дата, фото чека (перекодируется, скрытые данные вроде геолокации удаляются).",
        "Для безопасности: IP‑адрес и тип браузера (ограничение попыток входа, история входов сотрудников).",
      ] },
      { h: "Зачем", li: [
        "Ответить на заявку и организовать занятия.",
        "Показывать кабинет, тесты и результаты.",
        "Принимать платежи и вести учёт.",
        "Защищать сайт от взлома и спама.",
      ] },
      { h: "Какие сервисы мы используем", li: [
        "Сервер с базой данных PostgreSQL: здесь работает сайт и хранятся все данные.",
        "Почтовый сервис (SMTP): отправляет коды подтверждения и восстановления пароля на ваш email.",
        "Telegram: уведомляет сотрудников о новой заявке (имя, телефон, курс) и о платежах.",
        "Click и Payme: если вы платите онлайн, они получают номер заказа и сумму. Данные карты видят только они, мы — никогда.",
        "Desmos: графический калькулятор в тестах загружается с desmos.com, ваш браузер подключается к нему.",
        "Anthropic (Claude AI): только сотрудники используют его для перевода текстов сайта и черновиков вопросов. Личные данные учеников не передаются.",
      ] },
      { h: "Cookie", p: ["Только необходимые: выбор языка, вход в кабинет (30 дней), вход сотрудников (12 часов, продлевается, пока панель открыта) и запомненное устройство 2FA для сотрудников (30 дней). Рекламных и аналитических cookie нет."] },
      { h: "Сколько храним", li: [
        "Кабинет — пока вы его не удалите.",
        "Заявки и платежи — хранятся как учётные записи центра.",
        "Коды из email действуют 3 минуты; счётчики безопасности хранятся от нескольких минут до часа.",
      ] },
      { h: "Ваши права", p: [
        "Обратитесь в центр, чтобы посмотреть или исправить свои данные.",
        "Аккаунт можно удалить самостоятельно: Кабинет → Настройки аккаунта → «Удалить аккаунт». Личные данные и результаты стираются; платежи и заявки остаются в учёте без связи с вами.",
      ] },
      { h: "Контакты", p: ["Вопросы? Позвоните по номеру ниже."] },
    ],
  },
};
