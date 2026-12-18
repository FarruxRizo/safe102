/* =========================================================
   SOS: «Yordam uchun» + katta qizil tugma → «Sizga yordam yuborilmoqda» + «Bekor qilish»
   - Login TALAB QILINMAYDI (server anonim token beradi)
   - Internet bo'lmasa: signal localStorage'da saqlanadi, SMS zaxira paketi ko'rsatiladi
     va avtomatik qayta yuboriladi. SOS hech qachon jimgina yo'qolmaydi.
   ========================================================= */
const Sos = (function () {
  const K = "safe102_sos_outbox";
  let active = null;       // joriy SOS yozuvi
  let retryTimer = null;
  let retryDelay = 4000;

  function outbox() { return store.get(K, []); }
  function saveOutbox(list) { store.set(K, list); }
  function persist(entry) {
    const list = outbox().filter(e => e.clientId !== entry.clientId);
    if (!entry.done) list.push(entry);
    saveOutbox(list);
  }
  function rid() {
    const a = new Uint8Array(9);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.random() * 256; });
    return Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
  }

  /* CRC16-CCITT (0x1021) — SMS paketi butunligi uchun */
  function crc16(str) {
    let crc = 0xffff;
    const bytes = new TextEncoder().encode(str);
    for (const b of bytes) {
      crc ^= b << 8;
      for (let i = 0; i < 8; i++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }
  function smsPacket(e) {
    const base = `SAFE102|SOS|${e.clientId.slice(0, 8).toUpperCase()}|${e.lat.toFixed(5)},${e.lng.toFixed(5)}|${Math.floor(e.createdAt / 1000)}`;
    return base + "|" + crc16(base);
  }

  /* ---------- UI ---------- */
  function showActive(on) {
    $("sosIdle").classList.toggle("hidden", on);
    $("sosActive").classList.toggle("hidden", !on);
  }
  function setLine(text) { $("sosStatusLine").textContent = text; }
  function showSms(e, on) {
    const box = $("sosSmsBox");
    if (!on || !smsFallbackEnabled()) { box.classList.add("hidden"); return; }
    const pkt = smsPacket(e);
    $("sosSmsPacket").textContent = pkt;
    $("sosSmsLink").setAttribute("href", "sms:102?body=" + encodeURIComponent(pkt));
    box.classList.remove("hidden");
  }
  function renderSent(t) {
    const st = Safe102Data.statusMeta(t.status);
    let line = `✓ Signal dispetcherga yetkazildi: ${t.code} • Holat: ${st ? st.label : t.status}`;
    if (t.inspector) line += ` • ${t.inspector}`;
    if (!Api.isServer()) line += " • Demo rejim: signal shu qurilmadagi dispetcher paneliga tushdi";
    setLine(line);
  }

  /* ---------- Yuborish ---------- */
  async function trigger() {
    if (active) { switchView("sos"); return; }
    const entry = {
      clientId: rid(),
      createdAt: Date.now(),
      lat: Safe102Data.TASHKENT_CENTER.lat, lng: Safe102Data.TASHKENT_CENTER.lng, gps: false,
      code: null, done: false, cancelRequested: false
    };
    active = entry;
    switchView("sos");
    showActive(true);
    setLine("📍 Joylashuv aniqlanmoqda va signal yuborilmoqda...");
    persist(entry); // tarmoqqa chiqishdan OLDIN saqlaymiz
    const pos = await Citizen.locate(2500);
    if (pos && !entry.code) { entry.lat = pos.lat; entry.lng = pos.lng; entry.gps = true; persist(entry); }
    retryDelay = 4000;
    attempt(entry);
  }

  async function attempt(entry) {
    clearTimeout(retryTimer);
    if (entry.done || entry.code) return;
    try {
      const r = await Api.sendSos({
        lat: entry.lat, lng: entry.lng, clientId: entry.clientId,
        address: entry.gps ? "" : "Toshkent (GPS aniqlanmadi — taxminiy)"
      });
      entry.code = r.ticket.code;
      persist(entry);
      Tickets.addLocal(r.ticket);
      Dispatcher.render();
      if (active === entry) { showSms(entry, false); renderSent(r.ticket); }
      if (entry.cancelRequested) await doCancel(entry);
      else { entry.done = true; persist(entry); }
    } catch (e) {
      const ra = e.status === 429 && e.data && e.data.retryAfter ? e.data.retryAfter * 1000 : 0;
      if (active === entry) {
        setLine(e.status === 429
          ? "⚠️ " + e.message
          : "⚠️ Internet yo‘q yoki server javob bermadi. Signal saqlandi, qayta urinilmoqda...");
        showSms(entry, true);
      }
      const delay = Math.max(ra, retryDelay);
      retryDelay = Math.min(30000, retryDelay * 2);
      retryTimer = setTimeout(() => attempt(entry), delay);
    }
  }

  async function doCancel(entry) {
    try {
      await Api.cancelTicket(entry.code);
      entry.done = true;
      persist(entry);
      const t = Tickets.mine.get(entry.code);
      if (t) { t.status = "CANCELLED"; Tickets.renderTracker(); }
      Dispatcher.render();
    } catch (e) {
      if (e.status === 409 || e.status === 403 || e.status === 404) { entry.done = true; persist(entry); return; }
      entry.cancelRequested = true;
      persist(entry);
      retryTimer = setTimeout(() => doCancel(entry), 5000);
    }
  }

  async function cancel() {
    const entry = active;
    active = null;
    clearTimeout(retryTimer);
    showActive(false);
    showSms(entry || {}, false);
    if (!entry) return;
    if (!entry.code) {
      // hali yetib bormagan signal — navbatdan olib tashlaymiz
      entry.done = true;
      persist(entry);
      showToast("✕ SOS bekor qilindi (signal yuborilmagan edi)");
      return;
    }
    entry.cancelRequested = true;
    persist(entry);
    await doCancel(entry);
    showToast("✕ SOS bekor qilindi: " + entry.code);
  }

  /* Serverdan holat o'zgarishi kelganda */
  function onTicket(t) {
    if (active && active.code === t.code) {
      if (t.status === "CANCELLED") { active = null; showActive(false); return; }
      renderSent(t);
    }
  }

  /* Sahifa qayta ochilganda yuborilmagan SOS ni tiklash */
  function resume() {
    const pending = outbox().filter(e => !e.done);
    pending.forEach(e => {
      if (e.code && e.cancelRequested) { doCancel(e); return; }
      if (e.code) { e.done = true; persist(e); return; }
      if (!active) {
        active = e;
        switchView("sos");
        showActive(true);
        setLine("⏳ Oldingi SOS signal yuborilmagan edi — qayta yuborilmoqda...");
        attempt(e);
      }
    });
  }

  window.addEventListener("online", () => {
    if (active && !active.code) { retryDelay = 4000; attempt(active); }
  });

  return { trigger, cancel, onTicket, resume, crc16, smsPacket, get active() { return active; } };
})();

function triggerSos() { Sos.trigger(); }
function cancelSos() { Sos.cancel(); }
