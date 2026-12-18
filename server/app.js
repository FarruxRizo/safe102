"use strict";
/* =========================================================
   SAFE 102 — EXPRESS + WEBSOCKET ILOVASI
   ========================================================= */
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const express = require("express");
const { WebSocketServer } = require("ws");

const data = require("../public/js/data.js");
const { signToken, verifyToken, safeEqual, newId, CITIZEN_TTL, DISPATCHER_TTL } = require("./auth");
const { createLimiter } = require("./ratelimit");
const { validateTicket, validateSos, validateStatus, validateProfile, cleanText } = require("./validate");

const PUBLIC_DIR = path.join(__dirname, "..", "public");
const INSPECTORS = ["Leytenant Namuna-14 (PPX)", "Kapitan Namuna-07 (YHXB)", "Serjant Namuna-22 (PPX)", "Tezkor guruh Namuna-01"];

/* ---------- Xavfsizlik sarlavhalari ---------- */
function securityHeaders(config) {
  const yandex = config.yandexMapsApiKey
    ? ["https://api-maps.yandex.ru", "https://*.yandex.ru", "https://*.yandex.net", "https://yastatic.net"]
    : [];
  const scriptSrc = ["'self'", "https://cdnjs.cloudflare.com", ...yandex];
  if (config.yandexMapsApiKey) scriptSrc.push("'unsafe-eval'"); // Yandex Maps 2.1 talab qiladi
  const csp = [
    "default-src 'self'",
    // Inline onclick atributlari uchun: script-src-attr. Inline <script> bloklari taqiqlangan.
    `script-src ${scriptSrc.join(" ")} 'unsafe-inline'`,
    `script-src-elem ${scriptSrc.join(" ")}`,
    "script-src-attr 'unsafe-inline'",
    `style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com ${yandex.join(" ")}`.trim(),
    `img-src 'self' data: blob: https://*.tile.openstreetmap.org https://tile.openstreetmap.org https://cdnjs.cloudflare.com ${yandex.join(" ")}`.trim(),
    `connect-src 'self' ws: wss: ${yandex.join(" ")}`.trim(),
    "font-src 'self' data:",
    "media-src 'self' blob: data:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'self' https://*.yandex.ru",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join("; ");
  return (req, res, next) => {
    res.setHeader("Content-Security-Policy", csp);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Permissions-Policy", "geolocation=(self), microphone=(self), camera=(self), payment=()");
    if (req.secure) res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
    next();
  };
}

/* ---------- Murojaatni rolga qarab ko'rsatish ---------- */
function viewTicket(t, auth) {
  const v = {
    code: t.code, type: t.type, category: t.category, categoryName: t.categoryName,
    priority: t.priority, status: t.status, confidential: !!t.confidential, article: t.article,
    desc: t.desc, address: t.address, lat: t.lat, lng: t.lng, inspector: t.inspector || "",
    hash: t.hash || "", evidence: t.evidence || null, createdAt: t.createdAt, updatedAt: t.updatedAt,
    seed: !!t.seed
  };
  const isOwner = auth && auth.role === "citizen" && auth.sub === t.ownerId;
  if (isOwner) {
    v.mine = true;
    v.citizen = { name: t.citizenName || "", phone: t.citizenPhone || "" };
  } else if (auth && auth.role === "dispatcher") {
    // Maxfiy signal: dispetcherga fuqaro ismi va telefoni ko'rsatilmaydi (O'RQ-445)
    v.citizen = t.confidential ? { hidden: true } : { name: t.citizenName || "", phone: t.citizenPhone || "" };
  }
  return v;
}

function createApp({ config, store }) {
  const app = express();
  app.disable("x-powered-by");
  if (config.trustProxy) app.set("trust proxy", 1);

  const limiters = Object.fromEntries(Object.entries(config.rateLimits).map(([k, v]) => [k, createLimiter(v)]));

  /* ---------- WebSocket klientlari ---------- */
  const clients = new Set();
  function broadcast(ticket, action) {
    for (const ws of clients) {
      if (ws.readyState !== 1) continue;
      const a = ws.auth;
      if (a.role === "dispatcher" || a.sub === ticket.ownerId) {
        ws.send(JSON.stringify({ type: "ticket", action, ticket: viewTicket(ticket, a) }));
      }
    }
  }

  /* ---------- Middleware ---------- */
  app.use(securityHeaders(config));
  app.use("/api", (req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
  app.use("/api", express.json({ limit: "32kb" }));

  function readAuth(req) {
    const h = req.get("authorization") || "";
    const m = /^Bearer\s+(.+)$/i.exec(h);
    return m ? verifyToken(m[1].trim(), config.tokenSecret) : null;
  }
  const requireAuth = (role) => (req, res, next) => {
    const auth = readAuth(req);
    if (!auth) return res.status(401).json({ error: "unauthorized", message: "Avtorizatsiya talab qilinadi" });
    if (role && auth.role !== role) return res.status(403).json({ error: "forbidden", message: "Bu amal uchun huquq yo‘q" });
    req.auth = auth;
    next();
  };
  const limit = (name, keyFn) => (req, res, next) => {
    const r = limiters[name].hit(keyFn(req));
    if (!r.ok) {
      res.setHeader("Retry-After", String(r.retryAfter));
      return res.status(429).json({ error: "rate_limited", retryAfter: r.retryAfter, message: `Juda ko‘p so‘rov. ${r.retryAfter} soniyadan keyin qayta urinib ko‘ring.` });
    }
    next();
  };
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  async function createCitizen() {
    const user = { id: newId("c_"), role: "citizen", name: "", phone: "", createdAt: new Date().toISOString() };
    await store.saveUser(user);
    return { user, token: signToken({ sub: user.id, role: "citizen" }, config.tokenSecret, CITIZEN_TTL) };
  }

  /* ---------- Dinamik mijoz konfiguratsiyasi ---------- */
  app.get("/js/config.js", (req, res) => {
    res.type("application/javascript").setHeader("Cache-Control", "no-cache");
    res.send(`window.SAFE102_CONFIG = ${JSON.stringify({ YANDEX_MAPS_API_KEY: config.yandexMapsApiKey, SERVER: true })};\n`);
  });

  /* ---------- API ---------- */
  app.get("/api/health", (req, res) => {
    res.json({ ok: true, mode: "server", store: store.kind, version: "3.0.0", time: new Date().toISOString() });
  });

  app.post("/api/auth/citizen", limit("citizenAuth", (r) => r.ip), wrap(async (req, res) => {
    const prev = req.body && typeof req.body.token === "string" ? verifyToken(req.body.token, config.tokenSecret) : null;
    if (prev && prev.role === "citizen") {
      const user = await store.getUser(prev.sub);
      if (user) return res.json({ token: req.body.token, user: publicUser(user) });
    }
    const { user, token } = await createCitizen();
    res.status(201).json({ token, user: publicUser(user) });
  }));

  app.post("/api/auth/dispatcher", wrap(async (req, res) => {
    const key = "login:" + req.ip;
    const chk = limiters.dispatcherLogin.check(key);
    if (!chk.ok) {
      res.setHeader("Retry-After", String(chk.retryAfter));
      return res.status(429).json({ error: "rate_limited", retryAfter: chk.retryAfter, message: "Juda ko‘p noto‘g‘ri urinish. Keyinroq qayta urinib ko‘ring." });
    }
    const { username, password } = req.body || {};
    const okUser = typeof username === "string" && safeEqual(username, config.dispatcherUser);
    const okPass = typeof password === "string" && safeEqual(password, config.dispatcherPassword);
    if (!okUser || !okPass) {
      limiters.dispatcherLogin.hit(key);
      return res.status(401).json({ error: "invalid_credentials", message: "Login yoki parol noto‘g‘ri" });
    }
    const token = signToken({ sub: "d_" + config.dispatcherUser, role: "dispatcher", name: config.dispatcherUser }, config.tokenSecret, DISPATCHER_TTL);
    res.json({ token, user: { id: "d_" + config.dispatcherUser, role: "dispatcher", name: config.dispatcherUser } });
  }));

  function publicUser(u) {
    return { id: u.id, role: u.role, name: u.name || "", phone: u.phone || "" };
  }

  app.get("/api/me", requireAuth(), wrap(async (req, res) => {
    if (req.auth.role === "dispatcher") return res.json({ user: { id: req.auth.sub, role: "dispatcher", name: req.auth.name || "" } });
    const user = await store.getUser(req.auth.sub);
    if (!user) return res.status(401).json({ error: "unauthorized", message: "Foydalanuvchi topilmadi" });
    res.json({ user: publicUser(user) });
  }));

  app.patch("/api/me", requireAuth("citizen"), wrap(async (req, res) => {
    const v = validateProfile(req.body);
    if (!v.ok) return res.status(400).json({ error: "validation", errors: v.errors });
    const user = await store.getUser(req.auth.sub);
    if (!user) return res.status(401).json({ error: "unauthorized" });
    Object.assign(user, v.value);
    await store.saveUser(user);
    res.json({ user: publicUser(user) });
  }));

  app.get("/api/tickets", requireAuth(), wrap(async (req, res) => {
    const list = req.auth.role === "dispatcher"
      ? await store.listTickets()
      : await store.listTickets({ ownerId: req.auth.sub });
    res.json({ tickets: list.map((t) => viewTicket(t, req.auth)) });
  }));

  async function newCode(type) {
    const n = await store.nextSeq();
    const year = new Date().getFullYear();
    return type === "SOS" ? "S102-SOS-" + String(n).padStart(6, "0") : `S102-${year}-` + String(n).padStart(6, "0");
  }

  app.post("/api/tickets", requireAuth("citizen"), limit("ticket", (r) => r.auth.sub), wrap(async (req, res) => {
    const v = validateTicket(req.body);
    if (!v.ok) return res.status(400).json({ error: "validation", errors: v.errors });
    const user = (await store.getUser(req.auth.sub)) || { name: "", phone: "" };
    const cat = data.categoryById(v.value.category);
    let hash = "", evidence = null;
    if (v.value.evidenceId) {
      const ev = await store.getEvidence(v.value.evidenceId);
      if (!ev || ev.ownerId !== req.auth.sub) return res.status(400).json({ error: "validation", errors: ["evidenceId: dalil topilmadi"] });
      hash = ev.sha256;
      evidence = { id: ev.id, name: ev.name, size: ev.size, sha256: ev.sha256, serverVerified: true, match: ev.match, receivedAt: ev.receivedAt };
    } else if (v.value.clientHash) {
      hash = v.value.clientHash;
      evidence = { sha256: hash, serverVerified: false };
    }
    const now = new Date().toISOString();
    const t = {
      code: await newCode("REPORT"),
      type: "REPORT",
      category: cat.id, categoryName: cat.name, priority: cat.priority, article: cat.article,
      status: "RECEIVED",
      confidential: v.value.confidential,
      desc: v.value.desc || `${cat.name} bo‘yicha tezkor murojaat.`,
      address: v.value.address || "",
      lat: v.value.lat, lng: v.value.lng,
      inspector: "", hash, evidence,
      citizenName: user.name || "", citizenPhone: user.phone || "",
      ownerId: req.auth.sub,
      createdAt: now, updatedAt: now,
      history: [{ status: "RECEIVED", at: now }]
    };
    await store.insertTicket(t);
    broadcast(t, "created");
    res.status(201).json({ ticket: viewTicket(t, req.auth) });
  }));

  // SOS hech qachon login talab qilmaydi: token bo'lmasa — jimgina anonim fuqaro yaratiladi
  app.post("/api/sos", wrap(async (req, res) => {
    let auth = readAuth(req);
    if (auth && auth.role !== "citizen") auth = null;
    const ipR = limiters.sosPerIp.hit("ip:" + req.ip);
    const userR = auth ? limiters.sosPerUser.hit(auth.sub) : { ok: true };
    if (!ipR.ok || !userR.ok) {
      const ra = Math.max(ipR.retryAfter || 0, userR.retryAfter || 0);
      res.setHeader("Retry-After", String(ra));
      return res.status(429).json({ error: "rate_limited", retryAfter: ra, message: "SOS chegarasi: 10 daqiqada 3 ta. Darhol 102 ga qo‘ng‘iroq qiling yoki SMS yuboring." });
    }
    const v = validateSos(req.body);
    if (!v.ok) return res.status(400).json({ error: "validation", errors: v.errors });

    let issuedToken = null;
    let user = auth ? await store.getUser(auth.sub) : null;
    if (!user) {
      const c = await createCitizen();
      user = c.user; issuedToken = c.token;
      auth = { sub: user.id, role: "citizen" };
      limiters.sosPerUser.hit(user.id);
    }
    const now = new Date().toISOString();
    const lat = v.value.lat ?? data.TASHKENT_CENTER.lat;
    const lng = v.value.lng ?? data.TASHKENT_CENTER.lng;
    const t = {
      code: await newCode("SOS"),
      type: "SOS",
      category: "SOS", categoryName: data.SOS_CATEGORY.name, priority: "CRITICAL", article: data.SOS_CATEGORY.article,
      status: "RECEIVED",
      confidential: true,
      desc: "Fuqaro SOS tugmasini bosdi. Ovozsiz favqulodda signal.",
      address: v.value.address || `GPS (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      lat, lng, gpsKnown: v.value.lat !== null,
      inspector: "", hash: "", evidence: null,
      citizenName: user.name || "", citizenPhone: user.phone || "",
      ownerId: user.id,
      clientId: v.value.clientId,
      createdAt: now, updatedAt: now,
      history: [{ status: "RECEIVED", at: now }]
    };
    await store.insertTicket(t);
    broadcast(t, "created");
    const body = { ticket: viewTicket(t, auth) };
    if (issuedToken) body.token = issuedToken;
    res.status(201).json(body);
  }));

  app.post("/api/tickets/:code/cancel", requireAuth(), wrap(async (req, res) => {
    const t = await store.getTicket(req.params.code);
    if (!t) return res.status(404).json({ error: "not_found", message: "Murojaat topilmadi" });
    if (req.auth.role !== "citizen" || t.ownerId !== req.auth.sub) return res.status(403).json({ error: "forbidden", message: "Faqat murojaat egasi bekor qila oladi" });
    if (t.status === "RESOLVED" || t.status === "CANCELLED") return res.status(409).json({ error: "conflict", message: "Murojaat allaqachon yopilgan" });
    const now = new Date().toISOString();
    const u = await store.updateTicket(t.code, { status: "CANCELLED", updatedAt: now, history: [...(t.history || []), { status: "CANCELLED", at: now }] });
    broadcast(u, "updated");
    res.json({ ticket: viewTicket(u, req.auth) });
  }));

  app.patch("/api/tickets/:code/status", requireAuth("dispatcher"), wrap(async (req, res) => {
    const v = validateStatus(req.body);
    if (!v.ok) return res.status(400).json({ error: "validation", errors: v.errors });
    const t = await store.getTicket(req.params.code);
    if (!t) return res.status(404).json({ error: "not_found", message: "Murojaat topilmadi" });
    if (t.status === "CANCELLED") return res.status(409).json({ error: "conflict", message: "Fuqaro murojaatni bekor qilgan" });
    const now = new Date().toISOString();
    const patch = { status: v.value.status, updatedAt: now, history: [...(t.history || []), { status: v.value.status, at: now, by: req.auth.sub }] };
    if (!t.inspector && v.value.status !== "RECEIVED") {
      patch.inspector = INSPECTORS[crypto.randomInt(INSPECTORS.length)];
    }
    const u = await store.updateTicket(t.code, patch);
    broadcast(u, "updated");
    res.json({ ticket: viewTicket(u, req.auth) });
  }));

  // Dalil yuklash: xom fayl tanasi; server SHA-256 ni o'zi hisoblaydi va mijoz xeshi bilan solishtiradi
  app.post("/api/evidence",
    requireAuth("citizen"),
    limit("evidence", (r) => r.auth.sub),
    express.raw({ type: () => true, limit: "10mb" }),
    wrap(async (req, res) => {
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (!buf.length) return res.status(400).json({ error: "validation", errors: ["Fayl bo‘sh"] });
      let name = "";
      try { name = decodeURIComponent(req.get("x-file-name") || "dalil.bin"); } catch { name = "dalil.bin"; }
      name = cleanText(name, 200) || "dalil.bin";
      const clientSha = (req.get("x-client-sha256") || "").toLowerCase();
      if (clientSha && !/^[a-f0-9]{64}$/.test(clientSha)) return res.status(400).json({ error: "validation", errors: ["X-Client-SHA256: hex bo‘lishi kerak"] });
      const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
      const ev = {
        id: newId("ev_"), ownerId: req.auth.sub, name, size: buf.length,
        mime: (req.get("content-type") || "application/octet-stream").slice(0, 100),
        sha256, clientSha256: clientSha || null,
        match: clientSha ? clientSha === sha256 : null,
        receivedAt: new Date().toISOString()
      };
      await store.saveEvidence(ev);
      const { ownerId, ...pub } = ev;
      res.status(201).json({ evidence: pub });
    })
  );

  app.use("/api", (req, res) => res.status(404).json({ error: "not_found" }));

  /* ---------- Statik fayllar ---------- */
  app.use(express.static(PUBLIC_DIR, {
    setHeaders(res, file) {
      if (file.endsWith("sw.js") || file.endsWith(".html") || file.endsWith(".webmanifest")) res.setHeader("Cache-Control", "no-cache");
    }
  }));

  // Xatoliklar
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && err.type === "entity.too.large") return res.status(413).json({ error: "too_large", message: "So‘rov hajmi juda katta" });
    if (err && err.type === "entity.parse.failed") return res.status(400).json({ error: "bad_json", message: "JSON noto‘g‘ri" });
    console.error("[safe102]", err);
    res.status(500).json({ error: "internal", message: "Server xatosi" });
  });

  /* ---------- HTTP + WS server ---------- */
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  server.on("upgrade", (req, socket, head) => {
    let url;
    try { url = new URL(req.url, "http://localhost"); } catch { socket.destroy(); return; }
    if (url.pathname !== "/ws") { socket.destroy(); return; }
    const auth = verifyToken(url.searchParams.get("token") || "", config.tokenSecret);
    if (!auth) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.auth = auth;
      ws.isAlive = true;
      clients.add(ws);
      ws.on("pong", () => { ws.isAlive = true; });
      ws.on("message", (m) => { if (String(m) === "ping") ws.send('{"type":"pong"}'); });
      ws.on("close", () => clients.delete(ws));
      ws.on("error", () => clients.delete(ws));
      ws.send(JSON.stringify({ type: "hello", role: auth.role }));
    });
  });
  const heartbeat = setInterval(() => {
    for (const ws of clients) {
      if (!ws.isAlive) { ws.terminate(); clients.delete(ws); continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch { /* ignore */ }
    }
  }, 30000);
  heartbeat.unref();

  async function close() {
    clearInterval(heartbeat);
    Object.values(limiters).forEach((l) => l.stop());
    for (const ws of clients) ws.terminate();
    await new Promise((r) => wss.close(() => r()));
    await new Promise((r) => server.close(() => r()));
    await store.close();
  }

  return { app, server, wss, close, limiters };
}

/* Bo'sh bazaga 30 ta to'qima namuna murojaat */
async function seedIfEmpty(store) {
  if ((await store.countTickets()) > 0) return 0;
  const list = data.generateSeed({ startSeq: 4790, count: 30 });
  for (const t of list) await store.insertTicket({ ...t, history: [{ status: t.status, at: t.updatedAt }] });
  await store.setSeqAtLeast(4790 + list.length);
  return list.length;
}

module.exports = { createApp, seedIfEmpty, viewTicket };
