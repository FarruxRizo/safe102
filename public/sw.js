/* Safe 102 service worker
   - statik fayllar: cache-first
   - /api va /ws: faqat tarmoq (network-only), hech qachon keshlanmaydi */
const CACHE = "safe102-static-v3.0.0";
const ASSETS = [
  "./", "./index.html", "./manifest.webmanifest", "./css/style.css",
  "./js/config.js", "./js/data.js", "./js/core.js", "./js/i18n.js", "./js/slides.js", "./js/crypto.js",
  "./js/legal-ai.js", "./js/api.js", "./js/tickets.js", "./js/map.js", "./js/citizen.js", "./js/sos.js", "./js/app.js",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("safe102-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;                       // POST/PATCH — har doim tarmoq
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;        // CDN, plitalar — brauzerning o'zi
  if (url.pathname.includes("/api/") || url.pathname.endsWith("/ws")) return; // network-only
  if (url.pathname.endsWith("/js/config.js")) {
    // server konfiguratsiyasi: avval tarmoq, bo'lmasa kesh
    event.respondWith(fetch(req).catch(() => caches.match(req)));
    return;
  }
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok && res.type === "basic") {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => req.mode === "navigate" ? caches.match("./index.html") : Response.error()))
  );
});
