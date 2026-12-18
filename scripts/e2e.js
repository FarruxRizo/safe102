/* Brauzer tekshiruvi (Playwright). Ishlatish:
 *   npm start            # boshqa terminalda (PORT=3000)
 *   BASE=http://localhost:3000 node scripts/e2e.js
 * Ixtiyoriy: LEAFLET_DIR=/path/to/leaflet/dist — CDN yopiq muhitda Leaflet'ni lokal nusxadan berish,
 *            SHOTS=/papka — skrinshotlar uchun.
 */
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const BASE = process.env.BASE || "http://localhost:3000";
const LEAFLET_DIR = process.env.LEAFLET_DIR || "";
const SHOTS = process.env.SHOTS || "";
const USER = process.env.DISPATCHER_USER || "dispetcher";
const PASS = process.env.DISPATCHER_PASSWORD || "safe102-demo";
const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");

let failures = 0;
function check(cond, msg) {
  console.log((cond ? "  ✓ " : "  ✗ ") + msg);
  if (!cond) failures++;
}

async function newCtx(browser, opts = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", ...opts });
  if (LEAFLET_DIR) {
    await ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/leaflet\/1\.9\.4\/leaflet\.min\.(js|css)/, (route, req) => {
      const isJs = req.url().endsWith(".js");
      route.fulfill({ body: fs.readFileSync(path.join(LEAFLET_DIR, isJs ? "leaflet.js" : "leaflet.css")), contentType: isJs ? "application/javascript" : "text/css" });
    });
    await ctx.route(/tile\.openstreetmap\.org/, route => route.fulfill({ body: PNG_1PX, contentType: "image/png" }));
  }
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", e => page.errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") page.errors.push(m.text()); });
  return { ctx, page };
}
async function shot(page, name) {
  if (!SHOTS) return;
  await page.waitForTimeout(450); // fadeIn / drawer animatsiyasi tugashi uchun
  await page.screenshot({ path: path.join(SHOTS, name + ".png") });
}

(async () => {
  const browser = await chromium.launch();

  console.log("1. Fuqaro: Bosh sahifa standart ko‘rinish");
  const A = await newCtx(browser, { viewport: { width: 1280, height: 900 }, geolocation: { latitude: 41.3, longitude: 69.25 }, permissions: ["geolocation"] });
  await A.page.goto(BASE + "/");
  await A.page.waitForFunction(() => document.getElementById("modeBadge").textContent.includes("Jonli"));
  check(await A.page.isVisible("#view-home"), "Bosh sahifa ochiq");
  check((await A.page.textContent("#modeBadge")).includes("Jonli server"), "Rejim belgisi: Jonli server");
  await shot(A.page, "01-home-light");

  console.log("2. Dispetcher: login");
  const B = await newCtx(browser, { viewport: { width: 1280, height: 1000 } });
  await B.page.goto(BASE + "/#dispatcher");
  await B.page.waitForSelector("#dispLogin:not(.hidden)");
  await B.page.fill("#dispUser", USER);
  await B.page.fill("#dispPass", "notogri");
  await B.page.click("#dispLoginBtn");
  await B.page.waitForFunction(() => document.getElementById("dispLoginError").textContent.length > 0);
  check(true, "Noto‘g‘ri parol rad etildi: " + (await B.page.textContent("#dispLoginError")));
  await B.page.fill("#dispPass", PASS);
  await B.page.click("#dispLoginBtn");
  await B.page.waitForSelector("#dispPanel:not(.hidden) .ticket-item");
  const qCount = await B.page.$$eval(".ticket-item", els => els.length);
  check(qCount >= 30, "Navbatda " + qCount + " ta murojaat");
  await B.page.waitForFunction(() => /Leaflet|Oflayn|Yandex/.test(document.getElementById("mapEngineTag").textContent));
  const engine = await B.page.textContent("#mapEngineTag");
  check(true, "Xarita: " + engine);
  const markerCount = await B.page.$$eval(".lf-marker, .svg-marker", els => els.length);
  check(markerCount >= 30, "Xaritada " + markerCount + " ta marker");
  check(await B.page.$$eval(".lf-pulse, .svg-pulse", els => els.length) > 0, "CRITICAL marker pulsatsiyada");
  await B.page.click('.filter-chip:has-text("CRITICAL")');
  const crit = await B.page.$$eval(".ticket-item", els => els.length);
  check(crit > 0 && crit < qCount, "Ustuvorlik filtri ishlaydi (CRITICAL: " + crit + ")");
  await B.page.click('.filter-chip:has-text("Barchasi")');
  await shot(B.page, "02-dispatcher");

  console.log("3. Jonli sinxron: fuqaro murojaati → dispetcher");
  await A.page.click('.cat-card[data-cat="YTH"]');
  await A.page.fill("#reportDesc", "E2E sinov: <img src=x onerror=alert(1)> haydovchi qochib ketdi");
  await A.page.check("#legalConsent");
  await A.page.click("#submitReportBtn");
  await A.page.waitForFunction(() => document.getElementById("trackerBody").style.display === "block");
  const code = (await A.page.textContent("#trTicketCode")).trim();
  check(/^S102-\d{4}-\d{6}$/.test(code), "Murojaat kodi: " + code);
  await B.page.waitForSelector(`.ticket-item[data-code="${code}"]`, { timeout: 5000 });
  check(true, "Dispetcher navbatida real vaqtda paydo bo‘ldi");
  check(await B.page.$$eval("img[src='x']", els => els.length) === 0, "XSS: foydalanuvchi matni esc() orqali");

  console.log("4. Holat o‘zgarishi → fuqaro trekeri");
  await B.page.click(`.ticket-item[data-code="${code}"]`);
  await B.page.click('.st-btn:has-text("Yo‘lda")');
  await A.page.waitForFunction(() => document.getElementById("trackerStatusTag").textContent.includes("Yo‘lda"), null, { timeout: 5000 });
  check(true, "Fuqaro trekeri: Yo‘lda");
  check((await A.page.textContent("#trInspector")).trim() !== "Tayinlanmoqda…", "Xodim biriktirildi");

  console.log("5. SOS oqimi (login yo‘q)");
  const C = await newCtx(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await C.page.goto(BASE + "/");
  await C.page.waitForFunction(() => document.getElementById("modeBadge").textContent.includes("Jonli"));
  await C.page.click("#dock-sos");
  check((await C.page.textContent("#sosIdle .sos-title")).includes("Yordam uchun"), "«Yordam uchun» yozuvi");
  await shot(C.page, "03-sos-idle-390");
  await C.page.click("#sosBigBtn");
  await C.page.waitForFunction(() => document.getElementById("sosStatusLine").textContent.includes("S102-SOS-"), null, { timeout: 8000 });
  check(await C.page.isVisible("text=Sizga yordam yuborilmoqda"), "«Sizga yordam yuborilmoqda» ko‘rinadi");
  const sosCode = (await C.page.textContent("#sosStatusLine")).match(/S102-SOS-\d+/)[0];
  await B.page.waitForSelector(`.ticket-item.critical[data-code="${sosCode}"]`, { timeout: 5000 });
  check(true, "Dispetcherga CRITICAL signal tushdi: " + sosCode);
  await shot(C.page, "04-sos-sending-390");
  await C.page.click(".sos-cancel-btn");
  await B.page.waitForFunction(c => {
    const el = document.querySelector(`.ticket-item[data-code="${c}"]`);
    return el && el.textContent.includes("Bekor qilindi");
  }, sosCode, { timeout: 5000 });
  check(true, "Bekor qilish dispetcherda ko‘rindi");

  console.log("6. Maxfiy signal: ism/telefon dispetcherga ko‘rinmaydi");
  const D = await newCtx(browser, { viewport: { width: 1280, height: 900 } });
  await D.page.goto(BASE + "/");
  await D.page.waitForFunction(() => document.getElementById("modeBadge").textContent.includes("Jonli"));
  await D.page.click(".top-left .pill-btn");
  await D.page.fill("#profileNameInput", "Sinov Foydalanuvchi");
  await D.page.fill("#profilePhoneInput", "+998 00 111 22 33");
  await D.page.click("text=💾 Saqlash");
  await D.page.waitForFunction(() => document.getElementById("profileName").textContent.includes("Sinov"));
  await D.page.click("#profileDrawer .close-btn");
  await D.page.click("#formConfidential + .slider");
  await D.page.check("#legalConsent");
  await D.page.click("#submitReportBtn");
  await D.page.waitForFunction(() => document.getElementById("trackerBody").style.display === "block");
  const cCode = (await D.page.textContent("#trTicketCode")).trim();
  await B.page.waitForSelector(`.ticket-item[data-code="${cCode}"]`);
  await B.page.click(`.ticket-item[data-code="${cCode}"]`);
  const detail = await B.page.textContent("#dispDetailBox");
  check(!detail.includes("Sinov Foydalanuvchi") && !detail.includes("111 22 33") && detail.includes("Maxfiy"), "Dispetcher kartochkasida shaxs yashirilgan");

  console.log("7. Oflayn SOS: saqlanadi, SMS paketi, keyin yetkaziladi");
  const E = await newCtx(browser, { viewport: { width: 390, height: 844 } });
  await E.page.goto(BASE + "/");
  await E.page.waitForFunction(() => document.getElementById("modeBadge").textContent.includes("Jonli"));
  await E.ctx.setOffline(true);
  await E.page.click("#dock-sos");
  await E.page.click("#sosBigBtn");
  await E.page.waitForSelector("#sosSmsBox:not(.hidden)", { timeout: 8000 });
  const pkt = await E.page.textContent("#sosSmsPacket");
  check(/^SAFE102\|SOS\|[0-9A-F]{8}\|[\d.]+,[\d.]+\|\d+\|[0-9A-F]{4}$/.test(pkt), "SMS paketi: " + pkt);
  check((await E.page.evaluate(() => JSON.parse(localStorage.getItem("safe102_sos_outbox") || "[]").length)) === 1, "SOS localStorage’da saqlandi");
  await shot(E.page, "05-sos-offline-390");
  await E.ctx.setOffline(false);
  await E.page.evaluate(() => window.dispatchEvent(new Event("online")));
  await E.page.waitForFunction(() => document.getElementById("sosStatusLine").textContent.includes("S102-SOS-"), null, { timeout: 15000 });
  check(true, "Internet qaytgach SOS yetkazildi");

  console.log("8. Tungi rejim, tillar, mobil 390px, AI");
  await A.page.click("#themeBtn");
  await shot(A.page, "06-home-dark");
  await A.page.click('.lang-btn[data-lang="cyr"]');
  check((await A.page.textContent("#tab-home")).includes("Бош саҳифа"), "Kirill: Бош саҳифа");
  check((await A.page.textContent("#trTicketCode")).trim() === code, "Kod transliteratsiya qilinmadi");
  await shot(A.page, "07-home-cyr-dark");
  await A.page.click('.lang-btn[data-lang="ru"]');
  check((await A.page.textContent("#tab-home")).includes("Главная"), "Rus: Главная");
  await A.page.click('.lang-btn[data-lang="uz"]');
  check((await A.page.textContent("#tab-home")).includes("Bosh sahifa"), "Lotinga qaytdi");
  await A.page.click("#themeBtn");
  await C.page.click("#dock-home");
  const overflow = await C.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check(!overflow, "390px da gorizontal siljish yo‘q");
  await shot(C.page, "08-home-390");
  await C.page.evaluate(() => openAi());
  await C.page.fill("#aiInput", "муж избил, телефон +998 90 123 45 67");
  await C.page.press("#aiInput", "Enter");
  await C.page.waitForSelector(".msg-ai .ai-sec");
  const ai = await C.page.textContent("#aiChatFeed");
  check(ai.includes("O‘RQ-561") && ai.includes("[MASKED_PHONE]") && ai.includes("rasmiy yuridik xulosa"), "AI: oilaviy zo‘ravonlik + PII + disclaimer");
  await shot(C.page, "09-ai-390");
  await C.page.click('.msg-ai button:has-text("102 ga murojaat")');
  check((await C.page.inputValue("#reportDesc")).length > 0 && await C.page.isVisible("#view-home"), "AI → 102 forma to‘ldirildi");

  console.log("9. Dispetcher chiqishi");
  await B.page.click("#dispLogoutBtn");
  check(await B.page.isVisible("#dispLogin"), "Chiqishdan keyin login oynasi");

  console.log("10. Profil → Dastur haqida (7 slayd)");
  await A.page.click(".top-left .pill-btn");
  await A.page.click("text=Dastur haqida");
  check(await A.page.isVisible("#view-about") && (await A.page.$$eval(".dot", d => d.length)) === 7, "Taqdimot 7 slayd");
  await A.page.click("text=Keyingi →"); await A.page.click("text=Keyingi →"); await A.page.click("text=Keyingi →"); await A.page.click("text=Keyingi →"); await A.page.click("text=Keyingi →");
  check((await A.page.textContent("#slideContainer")).includes("2026-yil mart"), "6-slayd: O‘RQ-547 yangi tahriri");

  const allErrors = [A, B, C, D, E].flatMap(x => x.page.errors).filter(e => !/favicon|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e));
  check(allErrors.length === 0, "Konsolda JS xatosi yo‘q" + (allErrors.length ? ": " + allErrors.join(" | ") : ""));

  await browser.close();
  console.log(failures ? `\n${failures} ta tekshiruv O‘TMADI` : "\nBarcha brauzer tekshiruvlari o‘tdi");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
