"use strict";
const crypto = require("crypto");

function loadConfig(env = process.env) {
  let tokenSecret = env.TOKEN_SECRET || "";
  if (!tokenSecret) {
    tokenSecret = crypto.randomBytes(32).toString("hex");
    if (env.NODE_ENV === "production") {
      console.warn("[safe102] OGOHLANTIRISH: TOKEN_SECRET o‘rnatilmagan — vaqtinchalik kalit yaratildi, qayta ishga tushganda barcha tokenlar bekor bo‘ladi.");
    }
  }
  return {
    port: Number(env.PORT) || 3000,
    databaseUrl: env.DATABASE_URL || "",
    pgSsl: env.PGSSL === "1" || env.PGSSL === "true",
    tokenSecret,
    dispatcherUser: env.DISPATCHER_USER || "dispetcher",
    dispatcherPassword: env.DISPATCHER_PASSWORD || "safe102-demo",
    yandexMapsApiKey: env.YANDEX_MAPS_API_KEY || "",
    seed: env.SEED_DEMO_DATA !== "0",
    trustProxy: env.TRUST_PROXY === "1" || env.TRUST_PROXY === "true",
    rateLimits: {
      ticket: { windowMs: 20 * 1000, max: 1 },
      sosPerUser: { windowMs: 10 * 60 * 1000, max: 3 },
      sosPerIp: { windowMs: 10 * 60 * 1000, max: 10 },
      dispatcherLogin: { windowMs: 15 * 60 * 1000, max: 5 },
      citizenAuth: { windowMs: 60 * 1000, max: 30 },
      evidence: { windowMs: 60 * 1000, max: 10 }
    }
  };
}

module.exports = { loadConfig };
