"use strict";
/* Xotiradagi sliding-window rate limiter */
function createLimiter({ windowMs, max }) {
  const hits = new Map();
  function recent(key, now) {
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length) hits.set(key, arr); else hits.delete(key);
    return arr;
  }
  function retryAfter(arr, now) {
    return Math.max(1, Math.ceil((windowMs - (now - arr[0])) / 1000));
  }
  const timer = setInterval(() => {
    const now = Date.now();
    for (const key of hits.keys()) recent(key, now);
  }, Math.max(windowMs, 30000));
  if (timer.unref) timer.unref();
  return {
    /** Urinishni hisoblaydi; limit oshsa {ok:false, retryAfter} */
    hit(key, now = Date.now()) {
      const arr = recent(key, now);
      if (arr.length >= max) return { ok: false, retryAfter: retryAfter(arr, now) };
      arr.push(now);
      hits.set(key, arr);
      return { ok: true };
    },
    /** Faqat tekshiradi, hisoblamaydi */
    check(key, now = Date.now()) {
      const arr = recent(key, now);
      if (arr.length >= max) return { ok: false, retryAfter: retryAfter(arr, now) };
      return { ok: true };
    },
    reset(key) { if (key === undefined) hits.clear(); else hits.delete(key); },
    stop() { clearInterval(timer); }
  };
}
module.exports = { createLimiter };
