"use strict";
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const AI = require("../public/js/legal-ai.js");
const I18N = require("../public/js/i18n.js");

describe("maskPii", () => {
  test("telefon, karta, JSHSHIR, pasport niqoblanadi", () => {
    const r = AI.maskPii("Tel +998 90 123 45 67, karta 8600 1234 5678 9012, JSHSHIR 31234567890123, pasport AA1234567");
    assert.equal(r.masked, "Tel [MASKED_PHONE], karta [MASKED_CARD], JSHSHIR [MASKED_PINFL], pasport [MASKED_PASSPORT]");
    assert.deepEqual(r.found.sort(), ["Bank kartasi", "JSHSHIR", "Pasport", "Telefon"].sort());
  });
  test("qisqa mobil format va chiziqchali karta", () => {
    assert.equal(AI.maskPii("raqamim 90 123 45 67").masked, "raqamim [MASKED_PHONE]");
    assert.equal(AI.maskPii("8600-1234-5678-9012").masked, "[MASKED_CARD]");
  });
  test("PII bo‘lmasa matn o‘zgarmaydi", () => {
    const r = AI.maskPii("Soat 01:30 da shovqin, 2026-yil");
    assert.equal(r.masked, "Soat 01:30 da shovqin, 2026-yil");
    assert.equal(r.found.length, 0);
  });
  test("tahlil niqoblangan matn ustida bajariladi", () => {
    const r = AI.analyzeLegalQuery("Firibgar 8600 1234 5678 9012 kartamdan pul yechdi");
    assert.ok(!r.masked.includes("8600"));
    assert.equal(r.topic.id, "fraud");
  });
});

describe("Huquqiy AI tasniflash", () => {
  const cases = [
    ["Qo‘shnim soat 01:30 da baland musiqa qo‘yib tinchlikni buzyapti", "noise"],
    ["Oilaviy zo‘ravonlik holati bo‘lyapti, nima qilish kerak?", "domestic"],
    ["YTH sodir bo‘ldi, ikkinchi haydovchi qochib ketdi", "yth"],
    ["Avtobusda telefonimni o‘g‘irlashdi", "theft"],
    ["Ko‘chada bezorilar janjal qilyapti", "hooligan"],
    ["Internetda men haqimda tuhmat tarqatishyapti", "defamation"],
    ["Pasportimni yo‘qotdim", "lost"],
    ["Kimdir yolg‘on xabar berib, bomba bor dedi", "false"],
    // o'zbek kirill
    ["Қўшним тунда баланд мусиқа қўйяпти", "noise"],
    ["Эрим мени урди", "domestic"],
    // rus kalit so'zlari
    ["Соседи шумят всю ночь", "noise"],
    ["Украли кошелёк в метро", "theft"],
    ["ДТП, водитель скрылся", "yth"],
    ["Муж избил меня", "domestic"],
    ["Клевета в соцсетях", "defamation"],
    ["Оскорбление на работе", "defamation"],
    ["Потерял телефон", "lost"],
    ["Хулиган во дворе", "hooligan"],
    ["Мошенник списал деньги с карта", "fraud"]
  ];
  for (const [q, id] of cases) {
    test(`${q} → ${id}`, () => {
      const r = AI.analyzeLegalQuery(q);
      assert.ok(r.topic, "mavzu topilishi kerak");
      assert.equal(r.topic.id, id);
    });
  }

  test("mos mavzu topilmasa — null (UI mavzu tugmalarini ko‘rsatadi)", () => {
    assert.equal(AI.analyzeLegalQuery("Assalomu alaykum, qalaysiz?").topic, null);
  });

  test("YTH: MJtK 137 — jarima, 2 yilgacha mahrum qilish, 15 sutkagacha qamoq; JK 266", () => {
    const t = AI.topicById("yth");
    assert.match(t.legal, /MJtK 137-modda/);
    assert.match(t.legal, /2 yilgacha/);
    assert.match(t.legal, /15 sutkagacha/);
    assert.match(t.legal, /JK 266-modda/);
  });

  test("har mavzu 4 qismli javob uchun to‘liq", () => {
    for (const t of AI.TOPICS) {
      assert.ok(t.simple && t.legal && t.steps.length >= 2 && t.catId && t.article, t.id);
    }
    assert.match(AI.DISCLAIMER, /rasmiy yuridik xulosa o‘rnini bosmaydi/);
  });

  test("faqat tekshirilgan moddalar ishlatiladi", () => {
    const allowed = ["MJtK 192", "MJtK 183", "JK 277", "MJtK 59-2", "JK 126-1", "O‘RQ-561", "JK 168", "169", "JK 166", "164", "JK 139", "140", "FK 192–194", "JK 237", "MJtK 137", "JK 266"];
    for (const t of AI.TOPICS) {
      const refs = t.article.split(/[,/]/).map((x) => x.trim().replace(/-modda$/, ""));
      for (const ref of refs) assert.ok(allowed.some((a) => ref.includes(a) || a.includes(ref)), `${t.id}: ${ref}`);
    }
  });
});

describe("Transliteratsiya", () => {
  test("kirill → lotin (tahlil uchun)", () => {
    assert.equal(AI.cyrillicToLatin("Ўзбекистон"), "O‘zbekiston");
    assert.equal(AI.cyrillicToLatin("ғалаба шаҳар"), "g‘alaba shahar");
    assert.equal(AI.cyrillicToLatin("ер"), "yer");
  });
  test("lotin → kirill (interfeys)", () => {
    const t = I18N.latinToCyrillic;
    assert.equal(t("O‘zbekiston"), "Ўзбекистон");
    assert.equal(t("Yo‘l hodisasi"), "Йўл ҳодисаси");
    assert.equal(t("Shubhali holat"), "Шубҳали ҳолат");
    assert.equal(t("ekipaj yo‘lda"), "экипаж йўлда");
    assert.equal(t("yangi yer"), "янги ер");
    assert.equal(t("Ma’lumot"), "Маълумот");
    assert.equal(t("Chiqish"), "Чиқиш");
    assert.equal(t("YUQORI"), "ЮҚОРИ");
  });
  test("kod, xesh, URL o‘zgarmaydi", () => {
    const t = I18N.latinToCyrillic;
    assert.equal(t("S102-2026-004821 holati"), "S102-2026-004821 ҳолати");
    assert.equal(t("SHA-256: 3c91a4b7d2e8f60512a98b7c6d5e4f3a"), "SHA-256: 3c91a4b7d2e8f60512a98b7c6d5e4f3a");
    assert.equal(t("https://lex.uz/docs/123"), "https://lex.uz/docs/123");
    assert.equal(t("SAFE102|SOS|ABCD"), "SAFE102|SOS|ABCD");
  });
});
