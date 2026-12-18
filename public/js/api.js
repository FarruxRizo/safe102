/* =========================================================
   API: server rejimi (Express + WebSocket) yoki DEMO rejim
   - /api/health javob bersa → «Jonli server»
   - aks holda (GitHub Pages, file://, server o'chiq) → «Demo rejim» (hammasi brauzerda)
   ========================================================= */
const Api = (function () {
  const D = window.Safe102Data;
  const K_CIT = "safe102_device_token";
  const K_DISP = "safe102_disp_token";
  let mode = "demo";
  let citizenToken = store.get(K_CIT, null);
  let dispToken = store.get(K_DISP, null);
  let me = { name: "", phone: "", id: "" };
  const sockets = {};

  function isServer() { return mode === "server"; }

  /* ---------- HTTP ---------- */
  async function request(method, path, body, opts) {
    opts = opts || {};
    const headers = Object.assign({}, opts.headers || {});
    if (opts.token) headers.Authorization = "Bearer " + opts.token;
    let payload;
    if (opts.raw) payload = body;
    else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), opts.timeout || 12000) : null;
    let res;
    try {
      res = await fetch("api/" + path, { method, headers, body: payload, signal: ctrl ? ctrl.signal : undefined, cache: "no-store" });
    } catch (e) {
      const err = new Error("Tarmoq bilan aloqa yo‘q");
      err.network = true;
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
    let data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) {
      const err = new Error((data && (data.message || (data.errors && data.errors.join("; ")))) || ("HTTP " + res.status));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function detect() {
    if (location.protocol === "file:") { mode = "demo"; return mode; }
    try {
      const h = await request("GET", "health", undefined, { timeout: 2500 });
      mode = h && h.ok && h.mode === "server" ? "server" : "demo";
    } catch (_) { mode = "demo"; }
    return mode;
  }

  /* ---------- Fuqaro: jimgina anonim qurilma tokeni ---------- */
  async function ensureCitizen() {
    if (!isServer()) {
      me = Object.assign({ id: "demo_me", name: "", phone: "" }, store.get("safe102_demo_profile", {}));
      return me;
    }
    const r = await request("POST", "auth/citizen", citizenToken ? { token: citizenToken } : {});
    citizenToken = r.token;
    store.set(K_CIT, citizenToken);
    me = r.user;
    return me;
  }
  function setCitizenToken(t) { citizenToken = t; store.set(K_CIT, t); }

  async function saveProfile(p) {
    if (!isServer()) {
      me = Object.assign({}, me, p);
      store.set("safe102_demo_profile", { name: me.name, phone: me.phone });
      return me;
    }
    if (!citizenToken) await ensureCitizen();
    const r = await request("PATCH", "me", p, { token: citizenToken });
    me = r.user;
    return me;
  }

  /* ---------- Dispetcher ---------- */
  function isDispatcher() { return !isServer() || !!dispToken; }
  async function loginDispatcher(username, password) {
    const r = await request("POST", "auth/dispatcher", { username, password });
    dispToken = r.token;
    store.set(K_DISP, dispToken);
    connect("dispatcher");
    return r.user;
  }
  function logoutDispatcher() {
    dispToken = null;
    store.del(K_DISP);
    disconnect("dispatcher");
  }
  async function checkDispatcher() {
    if (!isServer() || !dispToken) return false;
    try { await request("GET", "me", undefined, { token: dispToken }); return true; }
    catch (e) { if (e.status === 401 || e.status === 403) logoutDispatcher(); return false; }
  }

  /* ---------- Murojaatlar ---------- */
  async function listMine() {
    if (!isServer()) return Demo.list().filter(t => t.mine);
    const r = await request("GET", "tickets", undefined, { token: citizenToken });
    return r.tickets;
  }
  async function listAll() {
    if (!isServer()) return Demo.list();
    const r = await request("GET", "tickets", undefined, { token: dispToken });
    return r.tickets;
  }
  async function createTicket(p) {
    if (!isServer()) return Demo.create(p);
    if (!citizenToken) await ensureCitizen();
    const r = await request("POST", "tickets", p, { token: citizenToken });
    return r.ticket;
  }
  async function sendSos(p) {
    if (!isServer()) return { ticket: Demo.sos(p) };
    const r = await request("POST", "sos", p, { token: citizenToken || undefined, timeout: 8000 });
    if (r.token) { setCitizenToken(r.token); connect("citizen"); }
    return r;
  }
  async function cancelTicket(code) {
    if (!isServer()) return Demo.cancel(code);
    const r = await request("POST", "tickets/" + encodeURIComponent(code) + "/cancel", {}, { token: citizenToken });
    return r.ticket;
  }
  async function updateStatus(code, status) {
    if (!isServer()) return Demo.status(code, status);
    const r = await request("PATCH", "tickets/" + encodeURIComponent(code) + "/status", { status }, { token: dispToken });
    return r.ticket;
  }
  async function uploadEvidence(blob, name, clientSha) {
    if (!isServer()) return { evidence: null };
    if (!citizenToken) await ensureCitizen();
    return request("POST", "evidence", blob, {
      raw: true, token: citizenToken, timeout: 30000,
      headers: { "Content-Type": blob.type || "application/octet-stream", "X-File-Name": encodeURIComponent(name), "X-Client-SHA256": clientSha }
    });
  }

  /* ---------- WebSocket: jonli sinxronizatsiya ---------- */
  function wsUrl(token) {
    const base = new URL("ws", location.href);
    base.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    base.searchParams.set("token", token);
    return base.toString();
  }
  function connect(role) {
    if (!isServer() || typeof WebSocket === "undefined") return;
    const token = role === "dispatcher" ? dispToken : citizenToken;
    if (!token) return;
    disconnect(role);
    const st = { attempts: 0, closed: false, ws: null, timer: null };
    sockets[role] = st;
    const open = () => {
      if (st.closed) return;
      const ws = new WebSocket(wsUrl(role === "dispatcher" ? dispToken : citizenToken));
      st.ws = ws;
      ws.onopen = () => {
        st.attempts = 0;
        Tickets.onSocketState(role, true);
        Tickets.reload(role); // uzilish paytida o'tkazib yuborilgan o'zgarishlar
      };
      ws.onmessage = ev => {
        let msg; try { msg = JSON.parse(ev.data); } catch (_) { return; }
        if (msg.type === "ticket" && msg.ticket) Tickets.onServerEvent(role, msg);
      };
      ws.onclose = () => {
        Tickets.onSocketState(role, false);
        if (st.closed) return;
        st.attempts++;
        st.timer = setTimeout(open, Math.min(15000, 1000 * Math.pow(2, st.attempts - 1)));
      };
      ws.onerror = () => { try { ws.close(); } catch (_) {} };
    };
    open();
  }
  function disconnect(role) {
    const st = sockets[role];
    if (!st) return;
    st.closed = true;
    clearTimeout(st.timer);
    try { st.ws && st.ws.close(); } catch (_) {}
    delete sockets[role];
  }

  /* ---------- DEMO: brauzer ichidagi «server» ---------- */
  const Demo = (function () {
    let seq = 4900;
    const db = D.generateSeed({ startSeq: 4790, count: 30 }).map(t => Object.assign({}, t));
    function view(t) {
      const v = Object.assign({}, t);
      v.mine = t.ownerId === "demo_me";
      v.citizen = v.mine ? { name: t.citizenName, phone: t.citizenPhone }
        : (t.confidential ? { hidden: true } : { name: t.citizenName, phone: t.citizenPhone });
      delete v.ownerId; delete v.citizenName; delete v.citizenPhone;
      return v;
    }
    function nowIso() { return new Date().toISOString(); }
    function code(type) {
      const n = seq++;
      return type === "SOS" ? "S102-SOS-" + String(n).padStart(6, "0") : "S102-" + new Date().getFullYear() + "-" + String(n).padStart(6, "0");
    }
    function find(c) { return db.find(t => t.code === c); }
    function emit(t) { setTimeout(() => Tickets.onServerEvent("demo", { type: "ticket", action: "updated", ticket: view(t) }), 0); }
    return {
      list() { return db.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).map(view); },
      create(p) {
        const cat = D.categoryById(p.category);
        const t = {
          code: code("REPORT"), type: "REPORT", category: cat.id, categoryName: cat.name, priority: cat.priority, article: cat.article,
          status: "RECEIVED", confidential: !!p.confidential, desc: p.desc || (cat.name + " bo‘yicha tezkor murojaat."),
          address: p.address || "", lat: p.lat, lng: p.lng, inspector: "", hash: p.clientHash || "",
          evidence: p.clientHash ? { sha256: p.clientHash, serverVerified: false } : null,
          citizenName: me.name || "", citizenPhone: me.phone || "", ownerId: "demo_me",
          createdAt: nowIso(), updatedAt: nowIso()
        };
        db.unshift(t);
        emit(t);
        return view(t);
      },
      sos(p) {
        const lat = p.lat != null ? p.lat : D.TASHKENT_CENTER.lat;
        const lng = p.lng != null ? p.lng : D.TASHKENT_CENTER.lng;
        const t = {
          code: code("SOS"), type: "SOS", category: "SOS", categoryName: D.SOS_CATEGORY.name, priority: "CRITICAL", article: D.SOS_CATEGORY.article,
          status: "RECEIVED", confidential: true, desc: "Fuqaro SOS tugmasini bosdi. Ovozsiz favqulodda signal.",
          address: p.address || ("GPS (" + lat.toFixed(5) + ", " + lng.toFixed(5) + ")"), lat, lng, inspector: "", hash: "", evidence: null,
          citizenName: me.name || "", citizenPhone: me.phone || "", ownerId: "demo_me", createdAt: nowIso(), updatedAt: nowIso()
        };
        db.unshift(t);
        emit(t);
        return view(t);
      },
      cancel(c) {
        const t = find(c);
        if (!t) throw new Error("Murojaat topilmadi");
        if (t.ownerId !== "demo_me") { const e = new Error("Faqat murojaat egasi bekor qila oladi"); e.status = 403; throw e; }
        if (t.status === "RESOLVED" || t.status === "CANCELLED") { const e = new Error("Murojaat allaqachon yopilgan"); e.status = 409; throw e; }
        t.status = "CANCELLED"; t.updatedAt = nowIso();
        emit(t);
        return view(t);
      },
      status(c, s) {
        const t = find(c);
        if (!t) throw new Error("Murojaat topilmadi");
        if (t.status === "CANCELLED") { const e = new Error("Fuqaro murojaatni bekor qilgan"); e.status = 409; throw e; }
        t.status = s; t.updatedAt = nowIso();
        if (!t.inspector && s !== "RECEIVED") t.inspector = "Leytenant Namuna-14 (PPX)";
        emit(t);
        return view(t);
      }
    };
  })();

  return {
    detect, isServer, get mode() { return mode; }, get me() { return me; },
    ensureCitizen, saveProfile, setCitizenToken,
    isDispatcher, loginDispatcher, logoutDispatcher, checkDispatcher,
    listMine, listAll, createTicket, sendSos, cancelTicket, updateStatus, uploadEvidence,
    connect, disconnect, request
  };
})();
