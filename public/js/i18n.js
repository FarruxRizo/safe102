/* =========================================================
   I18N: O‘zbek (lotin) / Ўзбек (кирилл) / Русский
   - Kirill: lotin matndan avtomatik transliteratsiya
   - Rus: asosiy interfeys matnlari uchun lug‘at (topilmasa — o‘zbekcha qoladi)
   - Kod, xesh, URL, .notranslate elementlari o‘zgarmaydi
   ========================================================= */
(function (root) {
  "use strict";

  var APOS = "‘’ʻʼ'`";
  var MAP = {
    a: "а", b: "б", c: "с", d: "д", e: "е", f: "ф", g: "г", h: "ҳ", i: "и", j: "ж", k: "к", l: "л", m: "м",
    n: "н", o: "о", p: "п", q: "қ", r: "р", s: "с", t: "т", u: "у", v: "в", w: "в", x: "х", y: "й", z: "з"
  };
  // O'zgarmasdan qoladigan qisqartma va nomlar
  var KEEP = new Set(("SOS GPS SHA AI PII SMS CRC URL UTC WCAG AAA HTML JSON API PWA OneID MyID FaceID ID IT RAG OSM " +
    "Leaflet Yandex OpenStreetMap Safe PostgreSQL PostGIS WebSocket Node Express HMAC JWT CSP RLS AES iOS UX " +
    "Liquid Glass Chain of Custody Trust Score Thumb Zone Fallback Offline Stress Dark Mode Light lex uz gov Render GitHub Pages KB MB").split(" "));

  function isUpper(ch) { return ch !== ch.toLowerCase() && ch === ch.toUpperCase(); }
  function applyCase(src, out, nextSrc) {
    // src — manba bo'lagi (1–2 harf), out — kirill
    if (!isUpper(src[0])) return out;
    var allCaps = src.length > 1 ? isUpper(src[1]) : (nextSrc ? isUpper(nextSrc) : false);
    if (allCaps || out.length === 1) return out.toUpperCase();
    return out[0].toUpperCase() + out.slice(1);
  }

  /** Bitta harflar ketma-ketligini (so'zni) lotindan kirillga o'giradi */
  function wordToCyr(w) {
    var res = "";
    var lower = w.toLowerCase();
    var i = 0;
    // -tsiya / -tsion qo'shimchalari
    while (i < w.length) {
      var c = lower[i], n = lower[i + 1], n2 = lower[i + 2];
      var src, out;
      var nextIsApos = n !== undefined && APOS.indexOf(n) !== -1;
      if ((c === "o" || c === "g") && nextIsApos) {
        src = w.substr(i, 2); out = c === "o" ? "ў" : "ғ"; i += 2;
        res += isUpper(src[0]) ? out.toUpperCase() : out; continue;
      }
      if (APOS.indexOf(c) !== -1) { res += "ъ"; i += 1; continue; }
      if (c === "t" && n === "s" && n2 === "i" && (lower.substr(i + 3, 2) === "ya" || lower.substr(i + 3, 2) === "on")) {
        src = w.substr(i, 2); out = "ц"; i += 2; res += applyCase(src, out, w[i]); continue;
      }
      if (c === "s" && n === "h") { src = w.substr(i, 2); out = "ш"; i += 2; res += applyCase(src, out, w[i]); continue; }
      if (c === "c" && n === "h") { src = w.substr(i, 2); out = "ч"; i += 2; res += applyCase(src, out, w[i]); continue; }
      if (c === "y" && (n === "o" || n === "u" || n === "a" || n === "e")) {
        var o2 = lower[i + 2];
        if (!(n === "o" && o2 !== undefined && APOS.indexOf(o2) !== -1)) { // "yo‘" → "йў"
          src = w.substr(i, 2); out = { o: "ё", u: "ю", a: "я", e: "е" }[n]; i += 2; res += applyCase(src, out, w[i]); continue;
        }
      }
      if (c === "e") { out = i === 0 ? "э" : "е"; res += applyCase(w[i], out, w[i + 1]); i += 1; continue; }
      if (MAP[c]) { res += applyCase(w[i], MAP[c], w[i + 1]); i += 1; continue; }
      res += w[i]; i += 1;
    }
    return res;
  }

  var PROTECTED_WORD = /(:\/\/|www\.|@|\.(uz|com|org|net|ru|io)\b|\||_|\[|\]|\b[a-f0-9]{16,}\b)/i;
  var LETTER_RUN = new RegExp("[A-Za-z][A-Za-z" + APOS + "]*", "g");

  /** Matnni lotindan kirillga o'giradi (kod, xesh, URL lar saqlanadi) */
  function latinToCyrillic(text) {
    if (!text) return text;
    return String(text).split(/(\s+)/).map(function (word) {
      if (!word || /^\s+$/.test(word)) return word;
      if (PROTECTED_WORD.test(word)) return word;
      return word.replace(LETTER_RUN, function (run, offset, full) {
        var before = full[offset - 1], after = full[offset + run.length];
        if (/\d/.test(before || "") || /\d/.test(after || "")) return run; // S102, A4, ...
        var core = run.replace(new RegExp("[" + APOS + "]+$"), "");
        var tail = run.slice(core.length);
        if (KEEP.has(core)) return run;
        // so'z oxiridagi apostrof — qo'shtirnoq bo'lishi mumkin, tegmaymiz
        return wordToCyr(core) + tail;
      });
    }).join("");
  }

  /* ---------- Rus lug'ati ---------- */
  var RU = {
    "Bosh sahifa": "Главная", "Dispetcher": "Диспетчер", "Profil": "Профиль", "Huquqiy AI": "Юридический ИИ",
    "Raqamli tezkor yordam": "Цифровая экстренная помощь", "Demo rejim": "Демо-режим", "Jonli server": "Сервер онлайн",
    "Profil & Identifikatsiya": "Профиль и идентификация", "OneID / MyID & O‘RQ-445 Maxfiylik": "OneID / MyID и конфиденциальность (ЗРУ-445)",
    "Fuqaro": "Гражданин", "Telefon kiritilmagan": "Телефон не указан", "✓ Qurilma tokeni": "✓ Токен устройства",
    "Ism va telefon (murojaatlarda dispetcherga ko‘rinadi)": "Имя и телефон (видны диспетчеру в обращениях)",
    "Ism Familiya": "Имя Фамилия", "💾 Saqlash": "💾 Сохранить",
    "MyID Biometrik (FaceID) tekshiruv tayyor": "Биометрическая проверка MyID (FaceID) готова", "🔍 FaceID Skanerlash": "🔍 Сканировать FaceID",
    "Maxfiy signal (O‘RQ-445)": "Конфиденциальный сигнал (ЗРУ-445)", "Ism va telefon dispetcherga ko‘rsatilmaydi": "Имя и телефон не показываются диспетчеру",
    "Tungi rejim (Dark Mode)": "Ночной режим", "Kunduzgi: Och haki + To‘q ko‘k": "Дневной: светлый хаки + тёмно-синий",
    "Offline SMS Fallback": "Резервный SMS-канал", "Internet uzilganda SOS uchun SMS paketini ko‘rsatish": "Показывать SMS-пакет для SOS без интернета",
    "ℹ️ Dastur haqida (taqdimot)": "ℹ️ О программе (презентация)",
    "Huquqiy AI Maslahatchi": "Юридический ИИ-консультант", "lex.uz moddalari • PII Masking • AI-to-102": "Статьи lex.uz • Маскирование ПДн • ИИ→102",
    "🔊 Tungi shovqin": "🔊 Ночной шум", "💳 Kiberfiribgarlik (PII)": "💳 Кибермошенничество", "🛡 Oilaviy zo‘ravonlik": "🛡 Семейное насилие", "🚗 YTH javobgarligi": "🚗 Ответственность за ДТП",
    "Savolingizni yozing (masalan: shovqin, o‘g‘irlik)...": "Опишите ситуацию (например: шум, кража)...", "Yuborish": "Отправить",
    "🚨 SOS — Favqulodda ovozsiz signal": "🚨 SOS — экстренный беззвучный сигнал",
    "Gapira olmaydigan xavfli vaziyatda: 1 bosish, GPS, login talab qilinmaydi": "Если вы не можете говорить: одно нажатие, GPS, без входа",
    "SOS ekraniga o‘tish": "Открыть экран SOS", "Onlayn 102 Murojaat Yuborish": "Онлайн-обращение в 102",
    "✨ AI-to-102 to‘ldirdi": "✨ Заполнено ИИ", "1. Hodisa turini tanlang (3 soniya qoidasi)": "1. Выберите тип происшествия (правило 3 секунд)",
    "O‘RTA USTUVORLIK": "СРЕДНИЙ ПРИОРИТЕТ", "YUQORI USTUVORLIK": "ВЫСОКИЙ ПРИОРИТЕТ", "PAST USTUVORLIK": "НИЗКИЙ ПРИОРИТЕТ",
    "2. Qisqacha tavsif (yoki ovozli kiritish)": "2. Краткое описание (или голосовой ввод)", "🎙 Ovozli yozish": "🎙 Голосовой ввод", "🔴 Tinglanmoqda...": "🔴 Слушаю...",
    "Nima sodir bo‘ldi? Tafsilotlarni kiriting yoki Huquqiy AI dan avto-to‘ldiring...": "Что произошло? Опишите детали или заполните через юридический ИИ...",
    "3. Hodisa joyi (GPS / Manzil)": "3. Место происшествия (GPS / адрес)", "📍 GPS aniqlash": "📍 Определить GPS", "Koordinata:": "Координаты:",
    "4. Raqamli Dalil Muhrlash (SHA-256 Chain of Custody)": "4. Цифровая печать доказательства (SHA-256)", "JPK Maqbulligi": "Допустимость (УПК)",
    "📸 Demo dalil suratini muhrlash": "📸 Запечатать демо-фото",
    "Maxfiy signal (Shaxsni sir saqlash — O‘RQ-445)": "Конфиденциальный сигнал (ЗРУ-445)", "Ism va telefoningiz dispetcherga ko‘rsatilmaydi": "Ваше имя и телефон не будут показаны диспетчеру",
    "Majburiy huquqiy ogohlantirish:": "Обязательное предупреждение:", "102 Dispetcherga Yuborish": "Отправить диспетчеру 102",
    "Jonli Murojaat Trekeri": "Трекер обращения", "Faol kuzatuv": "Активное отслеживание",
    "Hozircha murojaat yo‘q. Murojaat yuboring — dispetcher holatni o‘zgartirishi bilan bu yerda jonli yangilanadi.": "Обращений пока нет. Отправьте обращение — статус будет обновляться здесь в реальном времени.",
    "Biriktirilgan xodim:": "Назначенный сотрудник:", "Taxminiy yetib kelish:": "Ожидаемое прибытие:", "✕ Murojaatni bekor qilish": "✕ Отменить обращение",
    "Huquqiy AI Tezkor Yordam": "Быстрая юридическая помощь", "✨ Huquqiy AI ni Ochish": "✨ Открыть юридический ИИ",
    "Murojaat yuborishdan oldin javobgarlik moddasini bilmoqchimisiz? AI savolingizni tahlil qilib, 102 kartochkasini tayyorlab beradi.": "Хотите узнать статью до обращения? ИИ проанализирует вопрос и подготовит карточку 102.",
    "Yordam uchun": "Для помощи", "Tugmani bosing — joylashuvingiz bilan favqulodda signal 102 dispetcheriga darhol yuboriladi. Login talab qilinmaydi.": "Нажмите кнопку — экстренный сигнал с вашим местоположением сразу уйдёт диспетчеру 102. Вход не требуется.",
    "Sizga yordam yuborilmoqda": "Помощь уже в пути", "Signal yuborilmoqda...": "Сигнал отправляется...", "Bekor qilish": "Отменить",
    "Internet yo‘q — signal qurilmada saqlandi va avtomatik qayta yuboriladi.": "Нет интернета — сигнал сохранён на устройстве и будет отправлен повторно автоматически.",
    "Zaxira sifatida quyidagi paketni 102 ga SMS qilib yuboring:": "В качестве резерва отправьте этот пакет SMS на 102:", "✉️ SMS yuborish": "✉️ Отправить SMS",
    "Dispetcher kirishi": "Вход для диспетчера", "Navbat va xarita faqat vakolatli xodimlar uchun.": "Очередь и карта — только для уполномоченных сотрудников.",
    "Foydalanuvchi": "Пользователь", "Parol": "Пароль", "Kirish": "Войти", "⎋ Chiqish": "⎋ Выйти",
    "102 Dispetcher Navbati (Jonli)": "Очередь диспетчера 102 (онлайн)", "● Sinxronlangan": "● Синхронизировано", "● Ulanmoqda…": "● Подключение…",
    "Toshkent xaritasi & Kartochka": "Карта Ташкента и карточка", "⛶ To‘liq ekran": "⛶ Во весь экран", "✕ Yopish": "✕ Закрыть",
    "Xarita yuklanmoqda…": "Карта загружается…", "Oflayn sxema": "Офлайн-схема", "Yandex Xaritalar": "Яндекс Карты", "Leaflet + OpenStreetMap": "Leaflet + OpenStreetMap",
    "Barchasi": "Все", "← Oldingi": "← Назад", "Keyingi →": "Далее →", "⚡ Ilovaga qaytish": "⚡ Вернуться в приложение",
    "👤 Profil": "👤 Профиль", "📱 102": "📱 102", "🚨 SOS": "🚨 SOS", "🛡 Inspektor": "🛡 Инспектор", "✨ AI": "✨ ИИ",
    "Qabul qilindi": "Принято", "Biriktirildi": "Назначено", "Yo‘lda": "В пути", "Joyida": "На месте", "Yakunlandi": "Завершено", "Bekor qilindi": "Отменено",
    "Jamoat tartibi": "Общественный порядок", "Shovqin, bezorilik": "Шум, хулиганство", "Oilaviy zo‘ravonlik": "Семейное насилие", "Himoya orderi, xavf": "Охранный ордер, угроза",
    "YTH / Yo‘l hodisasi": "ДТП", "To‘qnashuv, qochish": "Столкновение, скрылся", "Kiberfiribgarlik": "Кибермошенничество", "Karta, SMS kod": "Карта, SMS-код",
    "O‘g‘irlik / Talonchilik": "Кража / грабёж", "Mulkka tajovuz": "Посягательство на имущество", "Shubhali holat": "Подозрительная ситуация", "Profilaktika signali": "Профилактический сигнал",
    "Kategoriya:": "Категория:", "Manzil:": "Адрес:", "Maxfiylik:": "Конфиденциальность:", "Tavsif:": "Описание:", "Fuqaro:": "Гражданин:", "Vaqt:": "Время:",
    "SHA-256 Dalil Muhri:": "Печать доказательства SHA-256:", "Holatni yangilash (fuqaro trekeri bilan jonli sinxronlanadi):": "Изменить статус (синхронизируется с трекером гражданина):",
    "🗺 Yandex Kartada ochish": "🗺 Открыть в Яндекс Картах", "Murojaat tanlanmagan": "Обращение не выбрано", "Bu filtr bo‘yicha murojaat yo‘q": "Нет обращений по этому фильтру",
    "Sodda tushuntirish": "Простое объяснение", "Qonuniy asos": "Правовое основание", "Hozir nima qilish kerak?": "Что делать сейчас?",
    "⚡ 102 ga murojaat to‘ldirish": "⚡ Заполнить обращение в 102",
    "Bu dastlabki ma’lumot bo‘lib, rasmiy yuridik xulosa o‘rnini bosmaydi.": "Это предварительная информация и не заменяет официальное юридическое заключение.",
    "Mavzuni aniqlay olmadim. Quyidagilardan birini tanlang:": "Не удалось определить тему. Выберите одну из тем:",
    "🌙 Tungi rejim yoqildi": "🌙 Ночной режим включён", "☀️ Kunduzgi rejim (Och haki + To‘q ko‘k)": "☀️ Дневной режим",
    "📍 GPS koordinata yangilandi": "📍 Координаты GPS обновлены", "📍 Toshkent demo GPS o‘rnatildi": "📍 Установлены демо-координаты Ташкента",
    "🔐 SHA-256 dalil muhri yaratildi": "🔐 Печать SHA-256 создана", "✨ Huquqiy AI 102 kartochkasini to‘ldirdi": "✨ ИИ заполнил карточку 102",
    "💾 Profil saqlandi": "💾 Профиль сохранён", "Login yoki parol noto‘g‘ri": "Неверный логин или пароль"
  };
  var RU_NORM = {};
  Object.keys(RU).forEach(function (k) { RU_NORM[k.replace(/\s+/g, " ").trim()] = RU[k]; });

  var lang = "uz";
  function tr(s) {
    if (s === undefined || s === null) return s;
    s = String(s);
    if (lang === "cyr") return latinToCyrillic(s);
    if (lang === "ru") {
      var key = s.replace(/\s+/g, " ").trim();
      if (Object.prototype.hasOwnProperty.call(RU_NORM, key)) {
        var lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
        return lead + RU_NORM[key] + trail;
      }
      return s;
    }
    return s;
  }

  /* ---------- DOM ga qo'llash ---------- */
  var textState = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, CODE: 1, TEXTAREA: 1, NOSCRIPT: 1, svg: 1 };
  var ATTRS = ["placeholder", "title", "aria-label"];
  var applying = false;

  function skipEl(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (SKIP_TAGS[e.tagName]) return true;
      if (e.classList && (e.classList.contains("notranslate") || e.classList.contains("leaflet-control-attribution"))) return true;
      if (e.getAttribute && e.getAttribute("translate") === "no") return true;
    }
    return false;
  }

  function apply(rootEl) {
    if (!textState || typeof document === "undefined") return;
    rootEl = rootEl || document.body;
    applying = true;
    try {
      var walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
      var node;
      while ((node = walker.nextNode())) {
        if (!node.nodeValue || !/[A-Za-z]/.test(node.nodeValue) && !textState.has(node)) continue;
        if (skipEl(node.parentElement)) continue;
        var st = textState.get(node);
        if (!st || node.nodeValue !== st.applied) st = { orig: node.nodeValue };
        var out = tr(st.orig);
        if (node.nodeValue !== out) node.nodeValue = out;
        st.applied = out;
        textState.set(node, st);
      }
      var els = rootEl.querySelectorAll ? rootEl.querySelectorAll("[placeholder],[title],[aria-label]") : [];
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if ((el.classList && el.classList.contains("notranslate")) || skipEl(el.parentElement)) continue;
        for (var a = 0; a < ATTRS.length; a++) {
          var name = ATTRS[a];
          if (!el.hasAttribute(name)) continue;
          var origAttr = "data-i18n-" + name;
          var appliedAttr = "data-i18n-applied-" + name;
          var cur = el.getAttribute(name);
          if (!el.hasAttribute(origAttr) || cur !== el.getAttribute(appliedAttr)) el.setAttribute(origAttr, cur);
          var val = tr(el.getAttribute(origAttr));
          el.setAttribute(name, val);
          el.setAttribute(appliedAttr, val);
        }
      }
    } finally {
      applying = false;
    }
  }

  var scheduled = false;
  function schedule() {
    if (scheduled || lang === "uz" && !hasTranslated) return;
    scheduled = true;
    (root.requestAnimationFrame || setTimeout)(function () { scheduled = false; apply(); });
  }
  var hasTranslated = false;

  function setLanguage(l) {
    if (["uz", "cyr", "ru"].indexOf(l) === -1) l = "uz";
    lang = l;
    if (l !== "uz") hasTranslated = true;
    try { localStorage.setItem("safe102_lang", l); } catch (_) {}
    if (typeof document !== "undefined") {
      document.documentElement.lang = l === "ru" ? "ru" : (l === "cyr" ? "uz-Cyrl" : "uz");
      var btns = document.querySelectorAll(".lang-btn");
      for (var i = 0; i < btns.length; i++) btns[i].classList.toggle("active", btns[i].getAttribute("data-lang") === l);
      apply();
    }
  }

  function init() {
    var saved = "uz";
    try { saved = localStorage.getItem("safe102_lang") || "uz"; } catch (_) {}
    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(function () { if (!applying) schedule(); })
        .observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    setLanguage(saved);
  }

  var api = { latinToCyrillic: latinToCyrillic, tr: tr, apply: apply, setLanguage: setLanguage, init: init, RU: RU, get lang() { return lang; } };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else {
    root.I18N = api;
    root.setLanguage = setLanguage;
  }
})(typeof window !== "undefined" ? window : globalThis);
