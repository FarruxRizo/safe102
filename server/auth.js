"use strict";
/* HMAC-SHA256 bilan imzolangan ixcham tokenlar: base64url(payload).base64url(imzo) */
const crypto = require("crypto");

const CITIZEN_TTL = 365 * 24 * 3600;
const DISPATCHER_TTL = 12 * 3600;

function hmac(body, secret) {
  return crypto.createHmac("sha256", secret).update(body).digest();
}

function signToken(payload, secret, ttlSec) {
  const now = Math.floor(Date.now() / 1000);
  const full = { ...payload, iat: now, exp: now + ttlSec };
  const body = Buffer.from(JSON.stringify(full)).toString("base64url");
  return body + "." + hmac(body, secret).toString("base64url");
}

function verifyToken(token, secret) {
  if (typeof token !== "string" || token.length > 2048) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = hmac(parts[0], secret);
  const got = Buffer.from(parts[1], "base64url");
  if (got.length !== expected.length || !crypto.timingSafeEqual(got, expected)) return null;
  let payload;
  try { payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")); } catch { return null; }
  if (!payload || typeof payload !== "object") return null;
  if (typeof payload.exp !== "number" || Math.floor(Date.now() / 1000) > payload.exp) return null;
  if (payload.role !== "citizen" && payload.role !== "dispatcher") return null;
  if (typeof payload.sub !== "string") return null;
  return payload;
}

/** Uzunlikka bog'liq bo'lmagan, vaqt bo'yicha xavfsiz satr solishtirish */
function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function newId(prefix) {
  return prefix + crypto.randomBytes(9).toString("hex");
}

module.exports = { signToken, verifyToken, safeEqual, newId, CITIZEN_TTL, DISPATCHER_TTL };
