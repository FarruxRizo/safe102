/* =========================================================
   XARITA: YANDEX_MAPS_API_KEY → Yandex Maps 2.1
           kalit bo'sh → Leaflet 1.9.4 + OpenStreetMap
           plitalar/skript yuklanmasa → oflayn sxema (SVG)
   Marker ranglari: CRITICAL qizil (pulsatsiya), HIGH to'q sariq, MEDIUM to'q ko'k, LOW yashil
   ========================================================= */
const MapView = (function () {
  const LEAFLET_JS = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
  const LEAFLET_CSS = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css";
  const CENTER = [Safe102Data.TASHKENT_CENTER.lat, Safe102Data.TASHKENT_CENTER.lng];
  const BOUNDS = { minLat: 41.18, maxLat: 41.43, minLng: 69.10, maxLng: 69.42 };

  let engine = null;        // "yandex" | "leaflet" | "offline"
  let started = false;
  let map = null;
  let layer = null;         // leaflet layer group / yandex collection
  let markers = {};
  let list = [];
  let selected = null;

  function color(p) { return (PRIORITY_META[p] || PRIORITY_META.LOW).color; }
  function hasCoords(t) { return typeof t.lat === "number" && typeof t.lng === "number"; }
  function setEngineTag(text) { const el = $("mapEngineTag"); if (el) el.textContent = text; }

  function loadScript(src, timeoutMs) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src; s.async = true; s.crossOrigin = "anonymous";
      const timer = setTimeout(() => reject(new Error("timeout")), timeoutMs || 8000);
      s.onload = () => { clearTimeout(timer); resolve(); };
      s.onerror = () => { clearTimeout(timer); reject(new Error("load error")); };
      document.head.appendChild(s);
    });
  }
  function loadCss(href) {
    if (document.querySelector('link[href="' + href + '"]')) return;
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = href; l.crossOrigin = "anonymous";
    document.head.appendChild(l);
  }

  function popupHtml(t) {
    const st = Safe102Data.statusMeta(t.status);
    const link = `https://yandex.uz/maps/?pt=${encodeURIComponent(t.lng + "," + t.lat)}&z=17&l=map`;
    return `<b class="notranslate">${esc(t.code)}</b><br/>${esc(t.categoryName || t.category)} • <b>${esc(t.priority)}</b><br/>` +
      `${esc(st ? st.label : t.status)}<br/><a class="ext-link" href="${esc(link)}" target="_blank" rel="noopener noreferrer">🗺 Yandex Kartada ochish</a>`;
  }
  function markerHtml(t) {
    const sel = t.code === selected;
    const size = sel ? 20 : 15;
    return `<div class="lf-marker ${t.priority === "CRITICAL" ? "lf-pulse" : ""} ${sel ? "sel" : ""}" style="width:${size}px;height:${size}px;background:${color(t.priority)}"></div>`;
  }

  /* ---------- Ishga tushirish ---------- */
  async function init() {
    if (started) return;
    started = true;
    const key = (window.SAFE102_CONFIG && window.SAFE102_CONFIG.YANDEX_MAPS_API_KEY) || "";
    if (key) {
      try { await initYandex(key); return; } catch (e) { console.warn("[map] Yandex yuklanmadi:", e.message); }
    }
    try { await initLeaflet(); } catch (e) {
      console.warn("[map] Leaflet yuklanmadi:", e.message);
      initOffline();
    }
  }

  async function initYandex(key) {
    setEngineTag("Xarita yuklanmoqda…");
    await loadScript("https://api-maps.yandex.ru/2.1/?apikey=" + encodeURIComponent(key) + "&lang=ru_RU", 10000);
    await new Promise((res, rej) => { if (!window.ymaps) return rej(new Error("ymaps yo‘q")); ymaps.ready(res); });
    $("mapCanvas").innerHTML = "";
    map = new ymaps.Map("mapCanvas", { center: CENTER, zoom: 11, controls: ["zoomControl"] }, { suppressMapOpenBlock: true });
    layer = new ymaps.GeoObjectCollection();
    map.geoObjects.add(layer);
    engine = "yandex";
    setEngineTag("Yandex Xaritalar");
    draw();
  }

  async function initLeaflet() {
    setEngineTag("Xarita yuklanmoqda…");
    loadCss(LEAFLET_CSS);
    if (!window.L) await loadScript(LEAFLET_JS, 8000);
    if (!window.L) throw new Error("L yo‘q");
    $("mapCanvas").innerHTML = "";
    map = L.map("mapCanvas", { zoomControl: true, attributionControl: true }).setView(CENTER, 11);
    const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "© OpenStreetMap"
    });
    let loaded = 0;
    tiles.on("tileload", () => { loaded++; });
    tiles.addTo(map);
    layer = L.layerGroup().addTo(map);
    engine = "leaflet";
    setEngineTag("Leaflet + OpenStreetMap");
    draw();
    // Plitalar 6 soniyada yuklanmasa — oflayn sxemaga o'tamiz
    setTimeout(() => {
      if (engine === "leaflet" && loaded === 0) {
        console.warn("[map] OSM plitalari yuklanmadi — oflayn sxema");
        try { map.remove(); } catch (_) {}
        map = null;
        initOffline();
      }
    }, 6000);
  }

  function initOffline() {
    engine = "offline";
    markers = {};
    $("mapCanvas").innerHTML = `
      <svg viewBox="0 0 500 290" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Toshkent oflayn sxemasi">
        <rect width="500" height="290" fill="var(--map-bg)" />
        <path d="M 0 185 Q 140 160 250 175 T 500 130" stroke="var(--map-water)" stroke-width="11" fill="none" opacity="0.65" />
        <path d="M 40 0 L 220 290 M 320 0 L 180 290 M 0 95 L 500 115 M 0 225 L 500 205" stroke="var(--map-road)" stroke-width="6" fill="none" />
        <circle cx="250" cy="145" r="88" stroke="var(--map-road)" stroke-width="5" fill="none" stroke-dasharray="6 4" />
        <text x="18" y="26" fill="var(--map-label)" font-size="11" font-weight="700">CHILONZOR</text>
        <text x="360" y="34" fill="var(--map-label)" font-size="11" font-weight="700">MIRZO ULUG‘BEK</text>
        <text x="200" y="148" fill="var(--map-label)" font-size="12" font-weight="800">TOSHKENT MARKAZ</text>
        <text x="365" y="272" fill="var(--map-label)" font-size="11" font-weight="700">YASHNOBOD</text>
        <g id="mapMarkers"></g>
      </svg>`;
    setEngineTag("Oflayn sxema");
    draw();
  }

  function project(t) {
    const x = (t.lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng) * 500;
    const y = (1 - (t.lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) * 290;
    return { x: Math.max(8, Math.min(492, x)), y: Math.max(8, Math.min(282, y)) };
  }

  /* ---------- Markerlarni chizish ---------- */
  function draw() {
    const pts = list.filter(hasCoords);
    if (engine === "offline") {
      const g = document.getElementById("mapMarkers");
      if (!g) return;
      // tanlangan marker eng ustida bo'lsin
      const ordered = pts.slice().sort((a, b) => (a.code === selected) - (b.code === selected));
      g.innerHTML = ordered.map(t => {
        const p = project(t);
        const r = t.code === selected ? 9 : 6;
        const c = color(t.priority);
        return `<g style="cursor:pointer;" data-code="${esc(t.code)}" class="svg-marker" onclick="Dispatcher.select(this.dataset.code, 'map')">
          ${t.priority === "CRITICAL" ? `<circle class="svg-pulse" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="${c}" opacity="0.5" />` : ""}
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r + 5}" fill="${c}" opacity="0.22" />
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="${c}" stroke="#ffffff" stroke-width="2" />
          <title>${esc(t.code)} • ${esc(t.priority)}</title>
        </g>`;
      }).join("");
      return;
    }
    if (engine === "leaflet" && map) {
      const keep = new Set();
      pts.forEach(t => {
        keep.add(t.code);
        const icon = L.divIcon({ className: "", html: markerHtml(t), iconSize: [20, 20], iconAnchor: [10, 10] });
        const z = t.code === selected ? 1000 : (t.priority === "CRITICAL" ? 500 : 0);
        let m = markers[t.code];
        if (m) {
          m.setLatLng([t.lat, t.lng]);
          m.setIcon(icon);
          m.setZIndexOffset(z);
          m.setPopupContent(popupHtml(t));
        } else {
          m = L.marker([t.lat, t.lng], { icon, zIndexOffset: z, title: t.code });
          m.bindPopup(popupHtml(t));
          m.on("click", () => Dispatcher.select(t.code, "map"));
          m.addTo(layer);
          markers[t.code] = m;
        }
      });
      Object.keys(markers).forEach(c => { if (!keep.has(c)) { layer.removeLayer(markers[c]); delete markers[c]; } });
      return;
    }
    if (engine === "yandex" && map) {
      layer.removeAll();
      markers = {};
      pts.forEach(t => {
        const Layout = ymaps.templateLayoutFactory.createClass(markerHtml(t));
        const pm = new ymaps.Placemark([t.lat, t.lng], { hintContent: t.code, balloonContent: popupHtml(t) }, {
          iconLayout: Layout, iconShape: { type: "Circle", coordinates: [8, 8], radius: 12 }, zIndex: t.code === selected ? 1000 : 1
        });
        pm.events.add("click", () => Dispatcher.select(t.code, "map"));
        layer.add(pm);
        markers[t.code] = pm;
      });
    }
  }

  function update(newList, sel) {
    list = newList || [];
    selected = sel;
    if (engine) draw();
  }

  function focus(code) {
    const t = list.find(x => x.code === code);
    if (!t || !hasCoords(t)) return;
    if (engine === "leaflet" && map && markers[code]) {
      map.flyTo([t.lat, t.lng], Math.max(map.getZoom(), 13), { duration: 0.6 });
      markers[code].openPopup();
    } else if (engine === "yandex" && map && markers[code]) {
      map.setCenter([t.lat, t.lng], Math.max(map.getZoom(), 13), { duration: 400 });
      markers[code].balloon.open();
    }
  }

  function invalidate() {
    if (engine === "leaflet" && map) map.invalidateSize();
    if (engine === "yandex" && map) map.container.fitToViewport();
  }

  function onThemeChange() { /* Rangli plitalar CSS filtri orqali moslanadi */ }

  return { init, update, focus, invalidate, onThemeChange, get engine() { return engine; } };
})();

/* To'liq ekran rejimi */
function toggleMapFullscreen() {
  const box = $("mapBox");
  const btn = $("mapFullBtn");
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  if (box.requestFullscreen && !box.classList.contains("map-full")) {
    if (fsEl) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else box.requestFullscreen().catch(() => { box.classList.add("map-full"); updateFsBtn(); MapView.invalidate(); });
    return;
  }
  box.classList.toggle("map-full");
  updateFsBtn();
  setTimeout(() => MapView.invalidate(), 50);
}
function updateFsBtn() {
  const box = $("mapBox");
  const on = !!(document.fullscreenElement === box || box.classList.contains("map-full"));
  $("mapFullBtn").textContent = on ? "✕ Yopish" : "⛶ To‘liq ekran";
}
document.addEventListener("fullscreenchange", () => { updateFsBtn(); setTimeout(() => MapView.invalidate(), 50); });
