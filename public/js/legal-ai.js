/* =========================================================
   HUQUQIY AI (kalit so'zlarga asoslangan prototip)
   - PII masking: telefon, karta, JSHSHIR, pasport tahlildan OLDIN niqoblanadi
   - Kirill (o'zbek/rus) matn lotinga transliteratsiya qilinib tahlil qilinadi
   - Har javob 4 qismli: sodda tushuntirish, qonuniy asos, nima qilish kerak, 102 tugmasi
   Moddalar ro'yxati topshiriqda tekshirilgan deb berilgan; yangi modda qo'shishdan oldin lex.uz dan tekshiring.
   ========================================================= */
(function (root) {
  "use strict";

  var DISCLAIMER = "Bu dastlabki ma’lumot bo‘lib, rasmiy yuridik xulosa o‘rnini bosmaydi.";

  /* ---------- PII masking ---------- */
  var PII_RULES = [
    { label: "Telefon", tag: "[MASKED_PHONE]", re: /\+?998[\s\-]?\(?\d{2}\)?[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2}\b/g },
    { label: "Bank kartasi", tag: "[MASKED_CARD]", re: /\b(?:\d{4}[\s\-]?){3}\d{4}\b/g },
    { label: "JSHSHIR", tag: "[MASKED_PINFL]", re: /\b\d{14}\b/g },
    { label: "Telefon", tag: "[MASKED_PHONE]", re: /\b(?:33|50|55|77|88|90|91|93|94|95|97|98|99)[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2}\b/g },
    { label: "Pasport", tag: "[MASKED_PASSPORT]", re: /\b[A-Za-z]{2}\s?\d{7}\b/g }
  ];
  function maskPii(text) {
    var masked = String(text || "");
    var found = [];
    PII_RULES.forEach(function (r) {
      r.re.lastIndex = 0;
      if (r.re.test(masked)) {
        if (found.indexOf(r.label) === -1) found.push(r.label);
        r.re.lastIndex = 0;
        masked = masked.replace(r.re, r.tag);
      }
    });
    return { masked: masked, found: found };
  }

  /* ---------- Kirill → lotin ---------- */
  var CYR = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "ё": "yo", "ж": "j", "з": "z", "и": "i", "й": "y", "к": "k",
    "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f", "х": "x",
    "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sh", "ъ": "’", "ы": "i", "ь": "", "э": "e", "ю": "yu", "я": "ya",
    "ў": "o‘", "қ": "q", "ғ": "g‘", "ҳ": "h"
  };
  var VOWELS_CYR = "аеёиоуўэюяыaeiou";
  function cyrillicToLatin(text) {
    var s = String(text || "");
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      var low = ch.toLowerCase();
      var up = ch !== low;
      var r;
      if (low === "е") {
        var prev = (s[i - 1] || "").toLowerCase();
        r = (!prev || /[\s\-"«(]/.test(prev) || VOWELS_CYR.indexOf(prev) !== -1 || prev === "ъ" || prev === "ь") ? "ye" : "e";
      } else if (Object.prototype.hasOwnProperty.call(CYR, low)) {
        r = CYR[low];
      } else {
        out += ch; continue;
      }
      if (up && r) r = r[0].toUpperCase() + r.slice(1);
      out += r;
    }
    return out;
  }
  function hasCyrillic(s) { return /[\u0400-\u04FF]/.test(s); }

  /** Tahlil uchun normallashtirish: kichik harf, apostroflarsiz lotin */
  function normalize(text) {
    var lat = cyrillicToLatin(text).toLowerCase();
    return lat.replace(/[‘’ʻʼ'`]/g, "").replace(/\s+/g, " ");
  }

  /* ---------- Mavzular ---------- */
  var TOPICS = [
    {
      id: "noise", label: "🔊 Tungi shovqin", catId: "JAMOAT_TARTIBI",
      kw: ["shovqin", "musiqa", "baland ovoz", "tungi", "tunda", "karaoke", "bazm", "tinchlik", "uxlat"],
      ru: ["шум", "музык", "громк", "спать не да"],
      article: "MJtK 192-modda",
      simple: "Tungi vaqtda baland musiqa yoki shovqin bilan atrofdagilarning osoyishtaligini buzish ma’muriy huquqbuzarlik hisoblanadi.",
      legal: "Ma’muriy javobgarlik to‘g‘risidagi kodeks (MJtK) 192-modda — tungi shovqin bilan fuqarolar osoyishtaligini buzish.",
      steps: ["Iloji bo‘lsa xotirjam ogohlantiring, janjalga kirishmang.", "Shovqinni audio/video yozib oling va SHA-256 bilan muhrlang (vaqt ko‘rinadi).", "Davom etsa — 102 ga yoki mahalla profilaktika inspektoriga murojaat qiling."],
      summary: "Tungi vaqtda baland shovqin (MJtK 192-modda)."
    },
    {
      id: "hooligan", label: "😠 Bezorilik", catId: "JAMOAT_TARTIBI",
      kw: ["bezori", "janjal", "mushtlash", "tegajoq", "mast ", "sokin", "dodlab", "jamoat joyida"],
      ru: ["хулиган", "драк", "дебош", "пьяный"],
      article: "MJtK 183 / JK 277-modda",
      simple: "Jamoat joyida tartibni buzish, tegajoqlik, so‘kinish — mayda bezorilik (ma’muriy). Zo‘ravonlik yoki og‘ir oqibat bilan bo‘lsa — jinoiy bezorilik.",
      legal: "MJtK 183-modda (mayda bezorilik); Jinoyat kodeksi (JK) 277-modda (bezorilik).",
      steps: ["Xavfsiz masofada turing, javob qaytarmang.", "Iloji bo‘lsa vaziyatni yozib oling, guvohlarni eslab qoling.", "Zo‘ravonlik xavfi bo‘lsa — darhol SOS yoki 102."],
      summary: "Jamoat joyida bezorilik (MJtK 183 / JK 277-modda)."
    },
    {
      id: "domestic", label: "🛡 Oilaviy zo‘ravonlik", catId: "OILAVIY_ZORAVONLIK",
      kw: ["oilaviy", "zoravon", "erim", "eri ", "turmush ortog", "tazyiq", "kaltak", "urdi", "uradi", "himoya order", "qaynona"],
      ru: ["муж", "избил", "бьет", "бьёт", "насили", "побо", "семейн"],
      article: "MJtK 59-2 / JK 126-1-modda, O‘RQ-561",
      simple: "Oila a’zosi tomonidan jismoniy, ruhiy, iqtisodiy yoki jinsiy tazyiq qonun bilan taqiqlangan. Jabrlanuvchiga himoya orderi beriladi.",
      legal: "O‘RQ-561 «Xotin-qizlarni tazyiq va zo‘ravonlikdan himoya qilish to‘g‘risida»gi Qonun (himoya orderi); MJtK 59-2-modda va JK 126-1-modda — oilaviy (maishiy) zo‘ravonlik uchun javobgarlik.",
      steps: ["Hozir xavf bo‘lsa — darhol SOS tugmasini bosing yoki 102 ga qo‘ng‘iroq qiling.", "Xavfsiz joyga o‘ting (qo‘shni, qarindosh).", "Jarohat bo‘lsa — tibbiy ko‘rikdan o‘ting, hujjatlarni saqlang.", "Profilaktika inspektoridan himoya orderi so‘rang."],
      summary: "Oilaviy zo‘ravonlik holati, tezkor himoya va inspektor aralashuvi zarur.",
      priority: "HIGH"
    },
    {
      id: "fraud", label: "💳 Kiberfiribgarlik", catId: "KIBERFIRIBGARLIK",
      kw: ["firib", "karta", "aldab", "aldadi", "sms kod", "kodni", "pul yechib", "pul yechil", "kiber", "onlayn dokon", "soxta sayt", "masked_card"],
      ru: ["мошенн", "карт", "обман", "смс", "код из"],
      article: "JK 168 / 169-modda",
      simple: "Aldov yo‘li bilan pul yoki mulkni egallash — firibgarlik; kartadan ruxsatsiz mablag‘ yechish — o‘g‘irlik sifatida baholanishi mumkin.",
      legal: "JK 168-modda (firibgarlik); JK 169-modda (o‘g‘irlik).",
      steps: ["Bankka qo‘ng‘iroq qilib kartani darhol bloklang.", "SMS kodlarni hech kimga aytmang, havolalarni ochmang.", "Chek, SMS va skrinshotlarni saqlang, SHA-256 bilan muhrlang.", "102 ga murojaat yuboring."],
      summary: "Bank kartasi orqali kiberfiribgarlik holati (JK 168/169-modda)."
    },
    {
      id: "theft", label: "🎒 O‘g‘irlik / talonchilik", catId: "OGIRLIK",
      kw: ["ogirla", "ogirlik", "ogri", "olib ketdi", "tortib oldi", "talon", "bosqin", "pichoq", "qurol bilan", "sumkam", "hamyon"],
      ru: ["украл", "краж", "вор", "грабеж", "грабёж", "ограб", "разбой", "отобрал"],
      article: "JK 169 / 166 / 164-modda",
      simple: "Yashirincha olish — o‘g‘irlik; ochiqdan-ochiq tortib olish — talonchilik; hayot yoki sog‘liq uchun xavfli zo‘rlik yoki tahdid bilan hujum — bosqinchilik.",
      legal: "JK 169-modda (o‘g‘irlik); JK 166-modda (talonchilik); JK 164-modda (bosqinchilik).",
      steps: ["Xavf davom etsa — darhol SOS.", "Shaxsni o‘zingiz ushlashga urinmang.", "Vaqt, joy, tashqi belgilar va guvohlarni yozib qo‘ying; yaqin atrofdagi kameralarni ayting.", "Telefon o‘g‘irlangan bo‘lsa — IMEI ni tayyorlang, bank kartalarini bloklang."],
      summary: "Mulkka tajovuz: o‘g‘irlik/talonchilik (JK 169/166/164-modda)."
    },
    {
      id: "yth", label: "🚗 YTH / joyidan ketib qolish", catId: "YTH",
      kw: ["yth", "avariya", "haydovchi", "mashina", "avtomobil", "toqnash", "tuqnash", "urib ketdi", "qochib ketdi", "yol hodisa", "piyoda", "urib qochdi"],
      ru: ["дтп", "авари", "водител", "машин", "сбил", "скрылся", "уехал с места"],
      article: "MJtK 137 / JK 266-modda",
      simple: "YTH ishtirokchisi bo‘lgan haydovchi hodisa joyini tark etishi taqiqlanadi va javobgarlikka sabab bo‘ladi.",
      legal: "MJtK 137-modda — YTH ishtirokchisining hodisa joyidan ketib qolishi: jarima yoki 2 yilgacha transport vositasini boshqarish huquqidan mahrum qilish yoki 15 sutkagacha ma’muriy qamoq. Odam jarohatlangan yoki halok bo‘lgan bo‘lsa — JK 266-modda bo‘yicha jinoiy javobgarlik.",
      steps: ["Jarohatlanganlar bo‘lsa — 103 va 102 ga darhol qo‘ng‘iroq qiling.", "Avtomobil raqami, rangi, markasi va yo‘nalishini yozib oling.", "Joy va izlarni suratga oling, SHA-256 bilan muhrlang.", "Guvohlarning aloqa ma’lumotlarini oling."],
      summary: "YTH va haydovchining hodisa joyidan ketib qolishi (MJtK 137-modda)."
    },
    {
      id: "defamation", label: "🗣 Tuhmat / haqorat", catId: "SHUBHALI",
      kw: ["tuhmat", "haqorat", "sokdi", "obroyimni", "sharaf", "qadr-qimmat", "yolgon tarqat"],
      ru: ["клевет", "оскорб", "унизил"],
      article: "JK 139 / 140-modda",
      simple: "Bila turib yolg‘on, obro‘ni to‘kuvchi ma’lumot tarqatish — tuhmat; shaxsning sha’ni va qadr-qimmatini odobsiz shaklda kamsitish — haqorat.",
      legal: "JK 139-modda (tuhmat); JK 140-modda (haqorat).",
      steps: ["Xabar, post va skrinshotlarni saqlang, SHA-256 bilan muhrlang.", "Guvohlarni qayd eting.", "Ariza bilan ichki ishlar organiga yoki sudga murojaat qiling."],
      summary: "Tuhmat yoki haqorat holati (JK 139/140-modda)."
    },
    {
      id: "lost", label: "🔎 Yo‘qotish / topilma", catId: "SHUBHALI",
      kw: ["yoqot", "yoqolgan", "yoqoldi", "topib oldim", "topdim", "topilma", "unutib qoldir"],
      ru: ["потерял", "потеря", "нашел", "нашёл", "находк"],
      article: "FK 192–194-modda",
      simple: "Topilgan buyumni egasiga qaytarish yoki ichki ishlar organiga topshirish kerak. Yo‘qotgan bo‘lsangiz — ariza bering va hujjat/kartalarni bloklang.",
      legal: "Fuqarolik kodeksi (FK) 192–194-moddalar — topilma.",
      steps: ["Oxirgi bo‘lgan joylaringiz, taksi/transport xizmatiga murojaat qiling.", "Hujjat yoki karta yo‘qolgan bo‘lsa — darhol bloklang va ariza bering.", "Buyum topgan bo‘lsangiz — egasiga yoki ichki ishlar organiga topshiring."],
      summary: "Buyum yo‘qotilishi / topilma (FK 192–194-modda).",
      priority: "LOW"
    },
    {
      id: "false", label: "📵 Yolg‘on xabar", catId: "SHUBHALI",
      kw: ["yolgon xabar", "yolgon chaqir", "soxta qongiroq", "hazil uchun", "prank", "bomba bor"],
      ru: ["ложн", "заведомо", "пранк"],
      article: "JK 237-modda",
      simple: "Xavf haqida bila turib yolg‘on xabar berish jinoiy javobgarlikka sabab bo‘ladi va haqiqiy yordamga muhtojlardan resurslarni chalg‘itadi.",
      legal: "JK 237-modda — bila turib yolg‘on xabar berish.",
      steps: ["Yolg‘on xabar haqida bilsangiz — 102 ga xabar bering.", "O‘zingiz xato chaqirgan bo‘lsangiz — darhol 102 ga qayta qo‘ng‘iroq qilib aniqlik kiriting."],
      summary: "Bila turib yolg‘on xabar berish holati (JK 237-modda)."
    }
  ];

  function topicById(id) {
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i];
    return null;
  }

  /**
   * So'rovni tasniflaydi. Natija: { topic|null, scores, masked, found, normalized }
   * Diqqat: tahlil faqat niqoblangan matn ustida bajariladi.
   */
  function analyzeLegalQuery(q) {
    var pii = maskPii(q);
    var norm = normalize(pii.masked);
    var rawLow = String(pii.masked).toLowerCase();
    var best = null, bestScore = 0, scores = {};
    TOPICS.forEach(function (t) {
      var s = 0;
      t.kw.forEach(function (k) { if (norm.indexOf(k) !== -1) s += 1; });
      t.ru.forEach(function (k) { if (rawLow.indexOf(k) !== -1) s += 1; });
      scores[t.id] = s;
      if (s > bestScore) { best = t; bestScore = s; }
    });
    return { topic: best, scores: scores, masked: pii.masked, found: pii.found, normalized: norm };
  }

  var api = {
    DISCLAIMER: DISCLAIMER, TOPICS: TOPICS, topicById: topicById,
    maskPii: maskPii, cyrillicToLatin: cyrillicToLatin, hasCyrillic: hasCyrillic, normalize: normalize,
    analyzeLegalQuery: analyzeLegalQuery
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  root.LegalAI = api;
  root.maskPii = maskPii;

  /* ---------- Brauzer UI ---------- */
  var aiResults = [];

  root.askAiPreset = function (text) {
    document.getElementById("aiInput").value = text;
    root.sendAiQuery();
  };

  function topicAnswerHtml(t, idx) {
    return '' +
      '<div style="margin-bottom:4px;"><span class="tag tag-blue">lex.uz • ' + esc(t.article) + '</span></div>' +
      '<div class="ai-sec"><h5>Sodda tushuntirish</h5><div>' + esc(t.simple) + '</div></div>' +
      '<div class="ai-sec"><h5>Qonuniy asos</h5><div>' + esc(t.legal) + '</div></div>' +
      '<div class="ai-sec"><h5>Hozir nima qilish kerak?</h5><ol>' + t.steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + '</ol></div>' +
      '<div style="margin-top:8px;"><button class="mini-btn" onclick="applyAiResult(' + idx + ')">⚡ 102 ga murojaat to‘ldirish</button></div>';
  }

  function disclaimerHtml() {
    return '<div style="margin-top:7px;font-size:11px;color:var(--text-muted);border-top:1px solid var(--divider);padding-top:5px;">' + esc(DISCLAIMER) + '</div>';
  }

  function appendAi(html) {
    var feed = document.getElementById("aiChatFeed");
    var div = document.createElement("div");
    div.className = "msg msg-ai";
    div.innerHTML = html;
    feed.appendChild(div);
    feed.scrollTop = feed.scrollHeight;
  }

  root.sendAiQuery = function () {
    var inp = document.getElementById("aiInput");
    var raw = inp.value.trim().slice(0, 600);
    if (!raw) return;
    inp.value = "";
    var feed = document.getElementById("aiChatFeed");
    var u = document.createElement("div");
    u.className = "msg msg-user notranslate";
    u.textContent = raw;
    feed.appendChild(u);

    var res = analyzeLegalQuery(raw);
    var piiBadge = res.found.length
      ? '<div style="margin-bottom:6px;padding:6px 8px;border-radius:9px;background:var(--badge-green-bg);color:var(--badge-green-fg);font-size:11.5px;">🛡 <b>PII Masking:</b> ' + esc(res.found.join(", ")) + ' niqoblandi → <code>' + esc(res.masked) + '</code></div>'
      : "";
    var cyrNote = hasCyrillic(raw)
      ? '<div style="margin-bottom:6px;font-size:11px;color:var(--text-muted);">🔤 Kirill matn lotinga o‘girib tahlil qilindi.</div>'
      : "";

    if (!res.topic) {
      appendAi(piiBadge + cyrNote +
        '<div style="font-weight:700;">Mavzuni aniqlay olmadim. Quyidagilardan birini tanlang:</div>' +
        '<div class="ai-topics">' + TOPICS.map(function (t) {
          return '<button class="ai-chip" onclick="aiPickTopic(\'' + t.id + '\')">' + esc(t.label) + '</button>';
        }).join("") + '</div>' +
        '<div style="margin-top:8px;font-size:12px;">Yoki vaziyat xavfli bo‘lsa — <a href="#" class="ext-link" onclick="switchView(\'sos\');return false;">SOS</a>.</div>' +
        disclaimerHtml());
      aiResults.push(null);
      root._lastAiQuery = res.masked;
      return;
    }
    var idx = aiResults.length;
    aiResults.push({ topic: res.topic, text: res.masked });
    appendAi(piiBadge + cyrNote + topicAnswerHtml(res.topic, idx) + disclaimerHtml());
  };

  root.aiPickTopic = function (id) {
    var t = topicById(id);
    if (!t) return;
    var idx = aiResults.length;
    aiResults.push({ topic: t, text: root._lastAiQuery || "" });
    appendAi('<div style="font-weight:700;margin-bottom:4px;">' + esc(t.label) + '</div>' + topicAnswerHtml(t, idx) + disclaimerHtml());
  };

  root.applyAiResult = function (idx) {
    var r = aiResults[idx];
    if (!r) return;
    selectCategory(r.topic.catId);
    var desc = r.topic.summary + (r.text ? " Vaziyat: " + r.text : "");
    document.getElementById("reportDesc").value = desc.slice(0, 1000);
    document.getElementById("aiPrefillBadge").style.display = "inline-flex";
    closeDrawers();
    switchView("home");
    showToast("✨ Huquqiy AI 102 kartochkasini to‘ldirdi");
  };
})(typeof window !== "undefined" ? window : globalThis);
