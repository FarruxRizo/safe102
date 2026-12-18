/* =========================================================
   SAFE 102 — UMUMIY MA'LUMOTLAR (brauzer + Node.js)
   Kategoriyalar, holatlar oqimi va TO'QIMA namuna murojaatlar.
   Diqqat: namuna ma'lumotlarning barchasi o'ylab topilgan —
   haqiqiy shaxslar, telefonlar yoki hodisalar emas.
   ========================================================= */
(function (root) {
  "use strict";

  var CATEGORIES = [
    { id: "JAMOAT_TARTIBI", ico: "🔊", name: "Jamoat tartibi", sub: "Shovqin, bezorilik", priority: "MEDIUM", article: "MJtK 192 / 183-modda" },
    { id: "OILAVIY_ZORAVONLIK", ico: "🛡", name: "Oilaviy zo‘ravonlik", sub: "Himoya orderi, xavf", priority: "HIGH", article: "MJtK 59-2 / JK 126-1-modda" },
    { id: "YTH", ico: "🚗", name: "YTH / Yo‘l hodisasi", sub: "To‘qnashuv, qochish", priority: "HIGH", article: "MJtK 137 / JK 266-modda" },
    { id: "KIBERFIRIBGARLIK", ico: "💳", name: "Kiberfiribgarlik", sub: "Karta, SMS kod", priority: "MEDIUM", article: "JK 168 / 169-modda" },
    { id: "OGIRLIK", ico: "🎒", name: "O‘g‘irlik / Talonchilik", sub: "Mulkka tajovuz", priority: "HIGH", article: "JK 169 / 166-modda" },
    { id: "SHUBHALI", ico: "⚠️", name: "Shubhali holat", sub: "Profilaktika signali", priority: "LOW", article: "Profilaktika tekshiruvi" }
  ];
  var SOS_CATEGORY = { id: "SOS", ico: "🚨", name: "🚨 SOS (Favqulodda)", priority: "CRITICAL", article: "Favqulodda 102 chaqiruv" };

  var STATUS_FLOW = [
    { key: "RECEIVED", label: "Qabul qilindi", eta: "6 daqiqa" },
    { key: "DISPATCHED", label: "Biriktirildi", eta: "5 daqiqa" },
    { key: "EN_ROUTE", label: "Yo‘lda", eta: "3 daqiqa" },
    { key: "ON_SCENE", label: "Joyida", eta: "Yetib keldi" },
    { key: "RESOLVED", label: "Yakunlandi", eta: "Yakunlandi" }
  ];
  var STATUS_CANCELLED = { key: "CANCELLED", label: "Bekor qilindi", eta: "—" };
  var PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

  // Toshkent chegarasi (taxminiy) va O'zbekiston koordinata oralig'i
  var TASHKENT_CENTER = { lat: 41.311081, lng: 69.240562 };
  var UZ_BOUNDS = { minLat: 37.0, maxLat: 46.0, minLng: 55.5, maxLng: 73.5 };

  function categoryById(id) {
    if (id === "SOS") return SOS_CATEGORY;
    for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === id) return CATEGORIES[i];
    return null;
  }
  function statusMeta(key) {
    if (key === "CANCELLED") return STATUS_CANCELLED;
    for (var i = 0; i < STATUS_FLOW.length; i++) if (STATUS_FLOW[i].key === key) return STATUS_FLOW[i];
    return null;
  }

  // Deterministik PRNG — har ishga tushishda bir xil namuna to'plami
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var DISTRICTS = [
    { name: "Chilonzor tumani", lat: 41.2756, lng: 69.2034 },
    { name: "Mirzo Ulug‘bek tumani", lat: 41.3385, lng: 69.3346 },
    { name: "Yunusobod tumani", lat: 41.3660, lng: 69.2890 },
    { name: "Yashnobod tumani", lat: 41.2910, lng: 69.3320 },
    { name: "Shayxontohur tumani", lat: 41.3260, lng: 69.2280 },
    { name: "Olmazor tumani", lat: 41.3500, lng: 69.2150 },
    { name: "Sergeli tumani", lat: 41.2270, lng: 69.2190 },
    { name: "Yakkasaroy tumani", lat: 41.2900, lng: 69.2560 },
    { name: "Mirobod tumani", lat: 41.2950, lng: 69.2790 },
    { name: "Uchtepa tumani", lat: 41.2950, lng: 69.1700 },
    { name: "Bektemir tumani", lat: 41.2090, lng: 69.3340 }
  ];

  var SAMPLE_DESC = {
    JAMOAT_TARTIBI: ["Hovlida tunda baland musiqa qo‘yilmoqda (namuna).", "Ko‘chada guruh bo‘lib janjal ko‘tarishmoqda (namuna).", "Bekatda mast shaxs o‘tkinchilarga tegajoqlik qilmoqda (namuna)."],
    OILAVIY_ZORAVONLIK: ["Qo‘shni xonadondan qichqiriq va yordam so‘rash ovozi eshitilmoqda (namuna).", "Ayol tazyiq ostida, himoya orderi so‘ramoqda (namuna)."],
    YTH: ["Chorrahada ikki avtomobil to‘qnashdi, jabrlanuvchi yo‘q (namuna).", "Avtomobil piyodani urib, joyidan ketib qoldi (namuna).", "Yo‘l chetida to‘qnashuv, tirbandlik yuzaga keldi (namuna)."],
    KIBERFIRIBGARLIK: ["SMS kod so‘rab qo‘ng‘iroq qilishdi, kartadan pul yechildi (namuna).", "Soxta onlayn do‘kon orqali to‘lov qilindi, tovar kelmadi (namuna)."],
    OGIRLIK: ["Avtobusda sumkadan telefon o‘g‘irlandi (namuna).", "Do‘kon oldidan velosiped olib ketildi (namuna).", "Ko‘chada qo‘l telefoni tortib olindi (namuna)."],
    SHUBHALI: ["Maktab yonida uzoq vaqt shubhali avtomobil turibdi (namuna).", "Podyezdda egasiz sumka qoldirilgan (namuna)."],
    SOS: ["Fuqaro SOS tugmasini bosdi (namuna signal)."]
  };

  /**
   * 30 ta TO'QIMA namuna murojaat yaratadi.
   * @param {object} [opts] { now: ms, startSeq: number, count: number }
   */
  function generateSeed(opts) {
    opts = opts || {};
    var now = opts.now || Date.now();
    var count = opts.count || 30;
    var seq = opts.startSeq || 4790;
    var year = new Date(now).getFullYear();
    var rnd = mulberry32(102);
    var statuses = ["RECEIVED", "RECEIVED", "DISPATCHED", "DISPATCHED", "EN_ROUTE", "ON_SCENE", "RESOLVED", "RESOLVED", "CANCELLED"];
    var list = [];
    for (var i = 0; i < count; i++) {
      var isSos = i % 10 === 3;
      var cat = isSos ? SOS_CATEGORY : CATEGORIES[Math.floor(rnd() * CATEGORIES.length)];
      var d = DISTRICTS[Math.floor(rnd() * DISTRICTS.length)];
      var lat = +(d.lat + (rnd() - 0.5) * 0.03).toFixed(6);
      var lng = +(d.lng + (rnd() - 0.5) * 0.03).toFixed(6);
      var descs = SAMPLE_DESC[cat.id];
      var status = statuses[Math.floor(rnd() * statuses.length)];
      if (isSos && status === "CANCELLED") status = "EN_ROUTE";
      var created = now - Math.floor(rnd() * 6 * 3600 * 1000) - i * 60000;
      var num = String(i + 1).padStart(2, "0");
      var confidential = cat.id === "OILAVIY_ZORAVONLIK" || isSos || rnd() < 0.2;
      var s = seq + i;
      var hex = "";
      for (var h = 0; h < 8; h++) hex += Math.floor(rnd() * 0xffffffff).toString(16).padStart(8, "0");
      list.push({
        code: isSos ? "S102-SOS-" + String(s).padStart(6, "0") : "S102-" + year + "-" + String(s).padStart(6, "0"),
        type: isSos ? "SOS" : "REPORT",
        category: cat.id,
        categoryName: cat.name,
        priority: cat.priority,
        status: status,
        confidential: confidential,
        article: cat.article,
        desc: descs[Math.floor(rnd() * descs.length)],
        address: "Toshkent sh., " + d.name + " (namuna manzil)",
        lat: lat,
        lng: lng,
        inspector: status === "RECEIVED" ? "" : "Inspektor Namuna-" + String(10 + Math.floor(rnd() * 40)) + " (PPX)",
        hash: hex,
        evidence: null,
        citizenName: "Namunaviy Fuqaro #" + num,
        citizenPhone: "+998 00 000 00 " + num,
        ownerId: "seed_citizen_" + num,
        seed: true,
        createdAt: new Date(created).toISOString(),
        updatedAt: new Date(created + 120000).toISOString()
      });
    }
    list.sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
    return list;
  }

  var api = {
    CATEGORIES: CATEGORIES,
    SOS_CATEGORY: SOS_CATEGORY,
    STATUS_FLOW: STATUS_FLOW,
    STATUS_CANCELLED: STATUS_CANCELLED,
    PRIORITIES: PRIORITIES,
    TASHKENT_CENTER: TASHKENT_CENTER,
    UZ_BOUNDS: UZ_BOUNDS,
    categoryById: categoryById,
    statusMeta: statusMeta,
    generateSeed: generateSeed
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Safe102Data = api;
})(typeof window !== "undefined" ? window : globalThis);
