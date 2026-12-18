"use strict";
const { CATEGORIES, STATUS_FLOW, UZ_BOUNDS } = require("../public/js/data.js");

const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
const STATUS_KEYS = new Set(STATUS_FLOW.map((s) => s.key));
const LIMITS = { desc: 1000, address: 200, name: 80, phone: 20, fileName: 200 };

function cleanText(v, max) {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") return null;
  // boshqaruv belgilarini olib tashlash (yangi qatordan tashqari)
  const s = v.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim();
  return s.length > max ? null : s;
}

function validCoord(lat, lng) {
  if (lat === undefined && lng === undefined) return { ok: true, lat: null, lng: null };
  if (lat === null && lng === null) return { ok: true, lat: null, lng: null };
  const la = Number(lat), ln = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return { ok: false };
  if (la < UZ_BOUNDS.minLat || la > UZ_BOUNDS.maxLat || ln < UZ_BOUNDS.minLng || ln > UZ_BOUNDS.maxLng) return { ok: false };
  return { ok: true, lat: +la.toFixed(6), lng: +ln.toFixed(6) };
}

function validateTicket(body) {
  const errors = [];
  if (!body || typeof body !== "object") return { ok: false, errors: ["Noto‘g‘ri so‘rov tanasi"] };
  if (!CATEGORY_IDS.has(body.category)) errors.push("category: ruxsat etilmagan kategoriya");
  const desc = cleanText(body.desc, LIMITS.desc);
  if (desc === null) errors.push(`desc: matn ${LIMITS.desc} belgidan oshmasligi kerak`);
  const address = cleanText(body.address, LIMITS.address);
  if (address === null) errors.push(`address: manzil ${LIMITS.address} belgidan oshmasligi kerak`);
  const c = validCoord(body.lat, body.lng);
  if (!c.ok) errors.push("lat/lng: koordinata O‘zbekiston oralig‘ida bo‘lishi kerak");
  if (body.confidential !== undefined && typeof body.confidential !== "boolean") errors.push("confidential: boolean bo‘lishi kerak");
  if (body.evidenceId !== undefined && body.evidenceId !== null && !/^ev_[a-f0-9]{18}$/.test(body.evidenceId)) errors.push("evidenceId: noto‘g‘ri format");
  if (body.clientHash !== undefined && body.clientHash !== null && !/^[a-f0-9]{64}$/.test(body.clientHash)) errors.push("clientHash: SHA-256 hex bo‘lishi kerak");
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      category: body.category,
      desc, address,
      lat: c.lat, lng: c.lng,
      confidential: body.confidential === true,
      evidenceId: body.evidenceId || null,
      clientHash: body.clientHash || null
    }
  };
}

function validateSos(body) {
  body = body && typeof body === "object" ? body : {};
  const c = validCoord(body.lat, body.lng);
  const address = cleanText(body.address, LIMITS.address);
  const errors = [];
  if (!c.ok) errors.push("lat/lng: koordinata O‘zbekiston oralig‘ida bo‘lishi kerak");
  if (address === null) errors.push("address: juda uzun");
  if (body.clientId !== undefined && (typeof body.clientId !== "string" || !/^[A-Za-z0-9_-]{6,64}$/.test(body.clientId))) errors.push("clientId: noto‘g‘ri format");
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { lat: c.lat, lng: c.lng, address: address || "", clientId: body.clientId || null } };
}

function validateStatus(body) {
  if (!body || !STATUS_KEYS.has(body.status)) return { ok: false, errors: ["status: ruxsat etilgan qiymatlar — " + [...STATUS_KEYS].join(", ")] };
  return { ok: true, value: { status: body.status } };
}

function validateProfile(body) {
  const errors = [];
  if (!body || typeof body !== "object") return { ok: false, errors: ["Noto‘g‘ri so‘rov tanasi"] };
  const name = cleanText(body.name, LIMITS.name);
  if (name === null) errors.push("name: 80 belgigacha matn");
  const phone = cleanText(body.phone, LIMITS.phone);
  if (phone === null || (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone))) errors.push("phone: telefon formati noto‘g‘ri");
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { name, phone } };
}

module.exports = { validateTicket, validateSos, validateStatus, validateProfile, cleanText, LIMITS, CATEGORY_IDS, STATUS_KEYS };
