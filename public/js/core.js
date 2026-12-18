/* =========================================================
   CORE: yordamchi funksiyalar, mavzu (tema), navigatsiya, drawer'lar
   ========================================================= */

/** XSS himoyasi: foydalanuvchi matni HTML ga FAQAT shu funksiya orqali tushadi */
function esc(v) {
  return String(v === undefined || v === null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function $(id) { return document.getElementById(id); }

const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch (_) { return fallback; }
  },
  set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {} },
  del(key) { try { localStorage.removeItem(key); } catch (_) {} }
};

function getUzTimestamp(d) {
  const date = d ? new Date(d) : new Date();
  try {
    return date.toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent" }) + " (UTC+5)";
  } catch (_) {
    return date.toISOString();
  }
}
function fmtTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  try {
    return d.toLocaleTimeString("uz-UZ", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit" });
  } catch (_) {
    return d.toISOString().slice(11, 16);
  }
}

/* ---------- Tema ---------- */
function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem("safe102_theme", theme); } catch (_) {}
  const btn = $("themeBtn");
  const drawerChk = $("drawerThemeToggle");
  if (btn) btn.textContent = theme === "dark" ? "☀️" : "🌙";
  if (drawerChk) drawerChk.checked = theme === "dark";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#071222" : "#0f2747");
  if (typeof MapView !== "undefined") MapView.onThemeChange();
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "light";
  const next = cur === "dark" ? "light" : "dark";
  setTheme(next);
  showToast(next === "dark" ? "🌙 Tungi rejim yoqildi" : "☀️ Kunduzgi rejim (Och haki + To‘q ko‘k)");
}
(function initTheme() {
  let saved = "light";
  try { saved = localStorage.getItem("safe102_theme") || "light"; } catch (_) {}
  setTheme(saved);
})();

/* ---------- Navigatsiya ---------- */
const VIEWS = ["home", "sos", "dispatcher", "about"];
let currentView = "home";

function switchView(name) {
  if (VIEWS.indexOf(name) === -1) name = "home";
  currentView = name;
  closeDrawers();
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll(".seg-btn").forEach(b => b.classList.remove("active"));
  $("view-" + name).classList.add("active");
  const tab = $("tab-" + name);
  if (tab) tab.classList.add("active");
  ["home", "sos", "dispatcher"].forEach(k => {
    const d = $("dock-" + k);
    if (d && k !== "sos") d.classList.toggle("active-dock", name === k);
  });
  if (name === "dispatcher" && typeof Dispatcher !== "undefined") Dispatcher.onShow();
  if (name === "about" && window.renderSlide) renderSlide();
  window.scrollTo({ top: 0 });
}

function openProfile() {
  closeDrawers();
  $("backdrop").classList.add("open");
  $("profileDrawer").classList.add("open");
}
function openAi() {
  closeDrawers();
  $("backdrop").classList.add("open");
  $("aiDrawer").classList.add("open");
  setTimeout(() => { const i = $("aiInput"); if (i && window.innerWidth > 640) i.focus(); }, 250);
}
function openAbout() { switchView("about"); }
function closeDrawers() {
  $("backdrop").classList.remove("open");
  $("profileDrawer").classList.remove("open");
  $("aiDrawer").classList.remove("open");
}
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawers(); });

function showToast(msg) {
  const t = $("toast");
  t.textContent = window.I18N ? I18N.tr(msg) : msg;
  t.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
}

function syncConfidential(val) {
  $("profileConfidential").checked = val;
  $("formConfidential").checked = val;
  store.set("safe102_confidential", !!val);
}

function setSmsFallback(on) { store.set("safe102_sms_fallback", !!on); }
function smsFallbackEnabled() { return store.get("safe102_sms_fallback", true) !== false; }

function runFaceIdScan() {
  const el = $("faceStatus");
  el.textContent = "⏳ MyID biometrik tekshiruv bajarilmoqda...";
  setTimeout(() => {
    el.textContent = "✅ FaceID muvaffaqiyatli tasdiqlandi (demo simulyatsiya)";
    $("idStatusTag").textContent = "✓ MyID (demo) tasdiqlangan";
    showToast("✅ MyID FaceID tasdiqlandi");
    if (window.I18N) I18N.apply();
  }, 900);
}
