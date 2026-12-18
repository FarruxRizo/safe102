"use strict";
const { loadConfig } = require("../server/config");
const { createMemoryStore } = require("../server/store/memory");
const { createApp, seedIfEmpty } = require("../server/app");

async function startServer(overrides = {}) {
  const base0 = loadConfig({ TOKEN_SECRET: "test-secret", DISPATCHER_USER: "disp", DISPATCHER_PASSWORD: "pass123" });
  // testlar ko'p anonim token yaratadi — faqat shu limitni ko'taramiz
  base0.rateLimits = { ...base0.rateLimits, citizenAuth: { windowMs: 60000, max: 10000 } };
  const config = { ...base0, ...overrides };
  const store = createMemoryStore();
  await store.init();
  await seedIfEmpty(store);
  const srv = createApp({ config, store });
  await new Promise((r) => srv.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  async function req(method, path, { body, token, headers = {}, raw } = {}) {
    const h = { ...headers };
    if (token) h.Authorization = "Bearer " + token;
    let payload;
    if (raw !== undefined) payload = raw;
    else if (body !== undefined) { h["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
    const res = await fetch(base + path, { method, headers: h, body: payload });
    let json = null;
    try { json = await res.json(); } catch { /* not json */ }
    return { status: res.status, body: json, headers: res.headers };
  }
  return { ...srv, base, req, store, config };
}

async function citizen(s) {
  const r = await s.req("POST", "/api/auth/citizen", { body: {} });
  return r.body.token;
}
async function dispatcher(s) {
  const r = await s.req("POST", "/api/auth/dispatcher", { body: { username: "disp", password: "pass123" } });
  return r.body.token;
}
module.exports = { startServer, citizen, dispatcher };
