"use strict";
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const WebSocket = require("ws");
const { startServer, citizen, dispatcher } = require("./helpers");
const { signToken, verifyToken } = require("../server/auth");

describe("Safe 102 API", () => {
  let s;
  before(async () => { s = await startServer(); });
  after(async () => { await s.close(); });

  test("GET /api/health — server rejimi va xavfsizlik sarlavhalari", async () => {
    const r = await s.req("GET", "/api/health");
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
    assert.equal(r.body.mode, "server");
    assert.match(r.headers.get("content-security-policy"), /default-src 'self'/);
    assert.match(r.headers.get("content-security-policy"), /cdnjs\.cloudflare\.com/);
    assert.match(r.headers.get("content-security-policy"), /tile\.openstreetmap\.org/);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("x-frame-options"), "DENY");
  });

  test("bo‘sh bazaga 30 ta to‘qima murojaat qo‘shiladi", async () => {
    const d = await dispatcher(s);
    const r = await s.req("GET", "/api/tickets", { token: d });
    assert.equal(r.status, 200);
    assert.ok(r.body.tickets.length >= 30);
    const seed = r.body.tickets.filter((t) => t.seed);
    assert.equal(seed.length, 30);
    for (const t of seed) {
      assert.ok(t.lat > 41 && t.lat < 41.5 && t.lng > 69 && t.lng < 69.5, "Toshkent koordinatasi");
      if (t.citizen && !t.citizen.hidden) assert.match(t.citizen.name, /^Namunaviy Fuqaro #\d+$/);
    }
    assert.ok(new Set(seed.map((t) => t.priority)).size >= 3, "turli ustuvorliklar");
    assert.ok(new Set(seed.map((t) => t.status)).size >= 3, "turli holatlar");
  });

  describe("autentifikatsiya va huquqlar", () => {
    test("fuqaro tokeni beriladi va qayta tasdiqlanadi", async () => {
      const r1 = await s.req("POST", "/api/auth/citizen", { body: {} });
      assert.equal(r1.status, 201);
      assert.equal(r1.body.user.role, "citizen");
      const r2 = await s.req("POST", "/api/auth/citizen", { body: { token: r1.body.token } });
      assert.equal(r2.status, 200);
      assert.equal(r2.body.user.id, r1.body.user.id);
    });

    test("token HMAC bilan imzolangan; soxtalashtirilgan token rad etiladi", async () => {
      const t = signToken({ sub: "x", role: "dispatcher" }, "boshqa-kalit", 3600);
      assert.equal(verifyToken(t, s.config.tokenSecret), null);
      const good = await citizen(s);
      const [body, sig] = good.split(".");
      const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url")), role: "dispatcher" })).toString("base64url") + "." + sig;
      const r = await s.req("GET", "/api/tickets", { token: forged });
      assert.equal(r.status, 401);
    });

    test("muddati o‘tgan token — 401", async () => {
      const t = signToken({ sub: "c_x", role: "citizen" }, s.config.tokenSecret, -10);
      const r = await s.req("GET", "/api/me", { token: t });
      assert.equal(r.status, 401);
    });

    test("tokensiz so‘rovlar — 401", async () => {
      assert.equal((await s.req("GET", "/api/tickets")).status, 401);
      assert.equal((await s.req("GET", "/api/me")).status, 401);
      assert.equal((await s.req("POST", "/api/tickets", { body: { category: "YTH" } })).status, 401);
      assert.equal((await s.req("PATCH", "/api/tickets/S102-2026-004790/status", { body: { status: "RESOLVED" } })).status, 401);
    });

    test("dispetcher login: noto‘g‘ri parol 401, to‘g‘ri — token", async () => {
      const bad = await s.req("POST", "/api/auth/dispatcher", { body: { username: "disp", password: "xato" } });
      assert.equal(bad.status, 401);
      const ok = await s.req("POST", "/api/auth/dispatcher", { body: { username: "disp", password: "pass123" } });
      assert.equal(ok.status, 200);
      const me = await s.req("GET", "/api/me", { token: ok.body.token });
      assert.equal(me.body.user.role, "dispatcher");
    });

    test("fuqaro holatni o‘zgartira olmaydi — 403; dispetcher murojaat yarata olmaydi — 403", async () => {
      const c = await citizen(s);
      const d = await dispatcher(s);
      const r1 = await s.req("PATCH", "/api/tickets/S102-2026-004790/status", { token: c, body: { status: "RESOLVED" } });
      assert.equal(r1.status, 403);
      const r2 = await s.req("POST", "/api/tickets", { token: d, body: { category: "YTH" } });
      assert.equal(r2.status, 403);
    });

    test("profil: ism va telefon saqlanadi, noto‘g‘ri telefon — 400", async () => {
      const c = await citizen(s);
      const ok = await s.req("PATCH", "/api/me", { token: c, body: { name: "Sinov Ism", phone: "+998 00 123 45 67" } });
      assert.equal(ok.status, 200);
      assert.equal(ok.body.user.name, "Sinov Ism");
      const bad = await s.req("PATCH", "/api/me", { token: c, body: { name: "A", phone: "<script>" } });
      assert.equal(bad.status, 400);
    });
  });

  describe("murojaatlar", () => {
    test("fuqaro faqat o‘z murojaatlarini ko‘radi", async () => {
      const c1 = await citizen(s), c2 = await citizen(s);
      const r = await s.req("POST", "/api/tickets", { token: c1, body: { category: "JAMOAT_TARTIBI", desc: "Shovqin", lat: 41.3, lng: 69.2 } });
      assert.equal(r.status, 201);
      assert.match(r.body.ticket.code, /^S102-\d{4}-\d{6}$/);
      assert.equal(r.body.ticket.priority, "MEDIUM", "ustuvorlikni server kategoriyadan belgilaydi");
      const l1 = await s.req("GET", "/api/tickets", { token: c1 });
      const l2 = await s.req("GET", "/api/tickets", { token: c2 });
      assert.deepEqual(l1.body.tickets.map((t) => t.code), [r.body.ticket.code]);
      assert.equal(l2.body.tickets.length, 0);
    });

    test("validatsiya: kategoriya, matn uzunligi, koordinata, status", async () => {
      const c = await citizen(s);
      const bad = [
        { category: "NOMAVJUD" },
        { category: "YTH", desc: "x".repeat(1001) },
        { category: "YTH", lat: 55.75, lng: 37.61 },
        { category: "YTH", lat: "abc", lng: 69 },
        { category: "YTH", confidential: "ha" }
      ];
      for (const body of bad) {
        const c2 = await citizen(s);
        const r = await s.req("POST", "/api/tickets", { token: c2, body });
        assert.equal(r.status, 400, JSON.stringify(body));
      }
      const d = await dispatcher(s);
      const r = await s.req("PATCH", "/api/tickets/S102-2026-004790/status", { token: d, body: { status: "HACKED" } });
      assert.equal(r.status, 400);
      const r404 = await s.req("PATCH", "/api/tickets/S102-0000-000000/status", { token: d, body: { status: "RESOLVED" } });
      assert.equal(r404.status, 404);
      assert.ok(c);
    });

    test("rate limit: 20 soniyada 1 ta murojaat — 429", async () => {
      const c = await citizen(s);
      const r1 = await s.req("POST", "/api/tickets", { token: c, body: { category: "YTH" } });
      assert.equal(r1.status, 201);
      const r2 = await s.req("POST", "/api/tickets", { token: c, body: { category: "YTH" } });
      assert.equal(r2.status, 429);
      assert.ok(Number(r2.headers.get("retry-after")) > 0);
    });

    test("holat oqimi: dispetcher o‘zgartiradi, xodim biriktiriladi", async () => {
      const c = await citizen(s);
      const d = await dispatcher(s);
      const t = (await s.req("POST", "/api/tickets", { token: c, body: { category: "OGIRLIK" } })).body.ticket;
      for (const st of ["DISPATCHED", "EN_ROUTE", "ON_SCENE", "RESOLVED"]) {
        const r = await s.req("PATCH", `/api/tickets/${t.code}/status`, { token: d, body: { status: st } });
        assert.equal(r.status, 200);
        assert.equal(r.body.ticket.status, st);
      }
      const mine = await s.req("GET", "/api/tickets", { token: c });
      assert.equal(mine.body.tickets[0].status, "RESOLVED");
      assert.ok(mine.body.tickets[0].inspector);
    });

    test("maxfiy signal: dispetcherga ism va telefon ko‘rsatilmaydi", async () => {
      const c = await citizen(s);
      await s.req("PATCH", "/api/me", { token: c, body: { name: "Maxfiy Sinov", phone: "+998 00 999 88 77" } });
      const t = (await s.req("POST", "/api/tickets", { token: c, body: { category: "OILAVIY_ZORAVONLIK", confidential: true } })).body.ticket;
      const d = await dispatcher(s);
      const all = await s.req("GET", "/api/tickets", { token: d });
      const seen = all.body.tickets.find((x) => x.code === t.code);
      assert.deepEqual(seen.citizen, { hidden: true });
      assert.ok(!JSON.stringify(all.body).includes("Maxfiy Sinov"));
      assert.ok(!JSON.stringify(all.body).includes("999 88 77"));
      // egasi o'zinikini to'liq ko'radi
      const own = await s.req("GET", "/api/tickets", { token: c });
      assert.equal(own.body.tickets[0].citizen.name, "Maxfiy Sinov");
      // ochiq murojaatda ko'rinadi
      const c2 = await citizen(s);
      await s.req("PATCH", "/api/me", { token: c2, body: { name: "Ochiq Sinov", phone: "+998 00 111 11 11" } });
      const t2 = (await s.req("POST", "/api/tickets", { token: c2, body: { category: "YTH" } })).body.ticket;
      const all2 = await s.req("GET", "/api/tickets", { token: d });
      assert.equal(all2.body.tickets.find((x) => x.code === t2.code).citizen.name, "Ochiq Sinov");
    });

    test("bekor qilish: faqat egasi (403), yopilgandan keyin — 409", async () => {
      const c = await citizen(s), other = await citizen(s);
      const d = await dispatcher(s);
      const t = (await s.req("POST", "/api/tickets", { token: c, body: { category: "SHUBHALI" } })).body.ticket;
      assert.equal((await s.req("POST", `/api/tickets/${t.code}/cancel`, { token: other })).status, 403);
      assert.equal((await s.req("POST", `/api/tickets/${t.code}/cancel`, { token: d })).status, 403);
      const ok = await s.req("POST", `/api/tickets/${t.code}/cancel`, { token: c });
      assert.equal(ok.status, 200);
      assert.equal(ok.body.ticket.status, "CANCELLED");
      assert.equal((await s.req("POST", `/api/tickets/${t.code}/cancel`, { token: c })).status, 409);
      assert.equal((await s.req("PATCH", `/api/tickets/${t.code}/status`, { token: d, body: { status: "DISPATCHED" } })).status, 409);
    });
  });

  describe("SOS", () => {
    test("login talab qilinmaydi: tokensiz SOS → CRITICAL + yangi token", async () => {
      const r = await s.req("POST", "/api/sos", { body: { lat: 41.31, lng: 69.24 } });
      assert.equal(r.status, 201);
      assert.equal(r.body.ticket.priority, "CRITICAL");
      assert.equal(r.body.ticket.type, "SOS");
      assert.match(r.body.ticket.code, /^S102-SOS-\d{6}$/);
      assert.ok(r.body.token, "anonim token qaytariladi");
      const cancel = await s.req("POST", `/api/tickets/${r.body.ticket.code}/cancel`, { token: r.body.token });
      assert.equal(cancel.status, 200);
      assert.equal(cancel.body.ticket.status, "CANCELLED");
    });

    test("GPS bo‘lmasa ham qabul qilinadi; noto‘g‘ri koordinata — 400", async () => {
      const s2 = await startServer();
      try {
        const r = await s2.req("POST", "/api/sos", { body: {} });
        assert.equal(r.status, 201);
        assert.ok(r.body.ticket.lat);
        const bad = await s2.req("POST", "/api/sos", { body: { lat: 0, lng: 0 } });
        assert.equal(bad.status, 400);
      } finally { await s2.close(); }
    });

    test("rate limit: 10 daqiqada 3 ta SOS — 4-si 429", async () => {
      const s2 = await startServer();
      try {
        const c = await citizen(s2);
        for (let i = 0; i < 3; i++) assert.equal((await s2.req("POST", "/api/sos", { token: c, body: {} })).status, 201);
        const r = await s2.req("POST", "/api/sos", { token: c, body: {} });
        assert.equal(r.status, 429);
        assert.match(r.body.message, /102/);
      } finally { await s2.close(); }
    });
  });

  test("dispetcher login urinishlari cheklangan — 429", async () => {
    const s2 = await startServer();
    try {
      for (let i = 0; i < 5; i++) {
        assert.equal((await s2.req("POST", "/api/auth/dispatcher", { body: { username: "disp", password: "x" + i } })).status, 401);
      }
      const r = await s2.req("POST", "/api/auth/dispatcher", { body: { username: "disp", password: "pass123" } });
      assert.equal(r.status, 429);
    } finally { await s2.close(); }
  });

  test("dalil: server SHA-256 ni o‘zi hisoblaydi va mijoz xeshi bilan solishtiradi", async () => {
    const c = await citizen(s);
    const data = Buffer.from("Safe102 sinov dalili " + Date.now());
    const sha = crypto.createHash("sha256").update(data).digest("hex");
    const ok = await s.req("POST", "/api/evidence", { token: c, raw: data, headers: { "Content-Type": "image/jpeg", "X-File-Name": "rasm.jpg", "X-Client-SHA256": sha } });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.evidence.sha256, sha);
    assert.equal(ok.body.evidence.match, true);
    const wrong = await s.req("POST", "/api/evidence", { token: c, raw: data, headers: { "X-Client-SHA256": "0".repeat(64) } });
    assert.equal(wrong.status, 201);
    assert.equal(wrong.body.evidence.match, false);
    assert.equal(wrong.body.evidence.sha256, sha);
    const t = await s.req("POST", "/api/tickets", { token: c, body: { category: "OGIRLIK", evidenceId: ok.body.evidence.id } });
    assert.equal(t.status, 201);
    assert.equal(t.body.ticket.hash, sha);
    assert.equal(t.body.ticket.evidence.serverVerified, true);
    // boshqa fuqaro birovning dalilini biriktira olmaydi
    const other = await citizen(s);
    const steal = await s.req("POST", "/api/tickets", { token: other, body: { category: "OGIRLIK", evidenceId: ok.body.evidence.id } });
    assert.equal(steal.status, 400);
    assert.equal((await s.req("POST", "/api/evidence", { raw: data })).status, 401);
  });

  describe("WebSocket", () => {
    function connect(token) {
      return new Promise((resolve, reject) => {
        const ws = new WebSocket(s.base.replace("http", "ws") + "/ws?token=" + encodeURIComponent(token));
        const queue = [];
        const waiters = [];
        ws.on("message", (m) => {
          const msg = JSON.parse(String(m));
          const w = waiters.findIndex((x) => x.pred(msg));
          if (w >= 0) waiters.splice(w, 1)[0].resolve(msg); else queue.push(msg);
        });
        ws.next = (pred, ms = 3000) => new Promise((res, rej) => {
          const i = queue.findIndex(pred);
          if (i >= 0) return res(queue.splice(i, 1)[0]);
          const timer = setTimeout(() => rej(new Error("WS xabari kelmadi")), ms);
          waiters.push({ pred, resolve: (m) => { clearTimeout(timer); res(m); } });
        });
        ws.on("open", () => resolve(ws));
        ws.on("error", reject);
        ws.on("unexpected-response", (req, res) => reject(new Error("HTTP " + res.statusCode)));
      });
    }

    test("tokensiz ulanish rad etiladi", async () => {
      await assert.rejects(connect("noto'g'ri"), /401/);
    });

    test("dispetcher barcha o‘zgarishlarni oladi; fuqaro faqat o‘zinikini", async () => {
      const d = await dispatcher(s);
      const c1 = await citizen(s), c2 = await citizen(s);
      const wd = await connect(d), w1 = await connect(c1), w2 = await connect(c2);
      try {
        await wd.next((m) => m.type === "hello");
        const t = (await s.req("POST", "/api/tickets", { token: c1, body: { category: "YTH", confidential: true } })).body.ticket;
        const md = await wd.next((m) => m.type === "ticket" && m.ticket.code === t.code);
        assert.equal(md.action, "created");
        assert.deepEqual(md.ticket.citizen, { hidden: true });
        const m1 = await w1.next((m) => m.type === "ticket" && m.ticket.code === t.code);
        assert.equal(m1.ticket.mine, true);
        await s.req("PATCH", `/api/tickets/${t.code}/status`, { token: d, body: { status: "EN_ROUTE" } });
        const upd = await w1.next((m) => m.type === "ticket" && m.ticket.status === "EN_ROUTE");
        assert.equal(upd.action, "updated");
        await assert.rejects(w2.next((m) => m.type === "ticket" && m.ticket.code === t.code, 400), /kelmadi/);
        // SOS dispetcherga darhol tushadi
        const sos = (await s.req("POST", "/api/sos", { body: {} })).body.ticket;
        const ms = await wd.next((m) => m.type === "ticket" && m.ticket.code === sos.code);
        assert.equal(ms.ticket.priority, "CRITICAL");
      } finally {
        wd.close(); w1.close(); w2.close();
      }
    });
  });

  test("statik fayllar va dinamik config.js", async () => {
    const r = await fetch(s.base + "/");
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Safe 102/);
    const cfg = await (await fetch(s.base + "/js/config.js")).text();
    assert.match(cfg, /SAFE102_CONFIG/);
    const sw = await fetch(s.base + "/sw.js");
    assert.equal(sw.status, 200);
    const mf = await (await fetch(s.base + "/manifest.webmanifest")).json();
    assert.ok(mf.icons.some((i) => i.sizes === "512x512"));
  });
});
