/* =========================================================
   MUROJAATLAR HOLATI: fuqaro trekeri + dispetcher navbati
   ========================================================= */
const STATUS_FLOW = Safe102Data.STATUS_FLOW;
const PRIORITY_META = {
  CRITICAL: { label: "CRITICAL", cls: "tag-red", color: "#dc2626" },
  HIGH: { label: "HIGH", cls: "tag-red", color: "#f97316" },
  MEDIUM: { label: "MEDIUM", cls: "tag-amber", color: "#1b3b6f" },
  LOW: { label: "LOW", cls: "tag-green", color: "#15803d" }
};

const Tickets = (function () {
  const mine = new Map();
  const all = new Map();
  let activeCode = store.get("safe102_active_ticket", null);

  function sorted(map) {
    return [...map.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }
  function upsert(map, t) {
    const prev = map.get(t.code);
    map.set(t.code, prev ? Object.assign({}, prev, t) : t);
  }

  async function reload(role) {
    try {
      if (role === "citizen" || role === "demo" || !role) {
        const list = await Api.listMine();
        mine.clear();
        list.forEach(t => mine.set(t.code, t));
        renderTracker();
      }
      if ((role === "dispatcher" || role === "demo" || !role) && Api.isDispatcher()) {
        const list = await Api.listAll();
        all.clear();
        list.forEach(t => all.set(t.code, t));
        Dispatcher.render();
      }
    } catch (e) {
      if (e.status === 401 && role === "dispatcher") { Api.logoutDispatcher(); Dispatcher.render(); }
    }
  }

  function onServerEvent(role, msg) {
    const t = msg.ticket;
    if (role === "demo") {
      upsert(all, t);
      if (t.mine) upsert(mine, t);
    } else if (role === "dispatcher") {
      upsert(all, t);
    } else {
      upsert(mine, t);
    }
    if (role !== "dispatcher" && mine.has(t.code)) renderTracker();
    if (role !== "dispatcher" && typeof Sos !== "undefined") Sos.onTicket(t);
    Dispatcher.render();
    if (role === "dispatcher" && msg.action === "created" && t.priority === "CRITICAL") {
      showToast("🚨 Yangi SOS signal: " + t.code);
    }
  }

  function onSocketState(role, ok) {
    if (role === "dispatcher") {
      const tag = $("syncTag");
      if (tag) {
        tag.textContent = ok ? "● Sinxronlangan" : "● Ulanmoqda…";
        tag.className = "tag " + (ok ? "tag-green" : "tag-amber");
      }
    }
  }

  function addLocal(t) {
    upsert(mine, Object.assign({ mine: true }, t));
    if (!Api.isServer()) upsert(all, t);
    setActive(t.code);
  }

  function setActive(code) {
    activeCode = code;
    store.set("safe102_active_ticket", code);
    renderTracker();
  }

  /* ---------- Fuqaro trekeri ---------- */
  function renderTracker() {
    const list = sorted(mine);
    const mineEl = $("mineList");
    if (list.length > 1) {
      mineEl.innerHTML = list.slice(0, 8).map(t =>
        `<button class="mine-chip notranslate ${t.code === activeCode ? "active" : ""}" data-code="${esc(t.code)}" onclick="Tickets.setActive(this.dataset.code)">${esc(t.code)}</button>`
      ).join("");
    } else mineEl.innerHTML = "";

    let t = mine.get(activeCode);
    if (!t) t = list[0];
    if (!t) {
      $("trackerEmpty").style.display = "block";
      $("trackerBody").style.display = "none";
      $("trackerStatusTag").textContent = "Faol kuzatuv";
      return;
    }
    activeCode = t.code;
    $("trackerEmpty").style.display = "none";
    $("trackerBody").style.display = "block";
    $("trTicketCode").textContent = t.code;
    $("trCategory").textContent = t.categoryName || t.category;
    $("trInspector").textContent = t.inspector || "Tayinlanmoqda…";
    const cancelled = t.status === "CANCELLED";
    const curIdx = STATUS_FLOW.findIndex(s => s.key === t.status);
    const meta = Safe102Data.statusMeta(t.status);
    $("trEta").textContent = meta ? meta.eta : "—";
    const tag = $("trackerStatusTag");
    tag.textContent = meta ? meta.label : t.status;
    tag.className = "tag " + (cancelled ? "tag-red" : (t.status === "RESOLVED" ? "tag-green" : "tag-blue"));
    $("trMeta").innerHTML = `${t.confidential ? "🔒 Maxfiy signal • " : ""}${esc(t.article)} • ${esc(getUzTimestamp(t.createdAt))}`;
    $("trackerSteps").innerHTML = STATUS_FLOW.map((s, idx) => {
      const cls = cancelled ? "" : (idx < curIdx ? "done" : (idx === curIdx ? "current" : ""));
      return `<div class="t-step ${cls}"><span class="step-num">${!cancelled && idx < curIdx ? "✓" : idx + 1}</span><span>${esc(s.label)}</span></div>`;
    }).join("") + (cancelled ? `<div class="t-step current"><span class="step-num">✕</span><span>Bekor qilindi</span></div>` : "");
    $("trCancelBtn").style.display = cancelled || t.status === "RESOLVED" ? "none" : "inline-flex";
  }

  async function cancel(code) {
    try {
      const t = await Api.cancelTicket(code);
      upsert(mine, t);
      if (!Api.isServer()) upsert(all, t);
      renderTracker();
      Dispatcher.render();
      showToast("✕ " + code + " bekor qilindi");
      return t;
    } catch (e) {
      showToast("⚠️ " + e.message);
      throw e;
    }
  }

  return {
    mine, all, reload, onServerEvent, onSocketState, addLocal, setActive, renderTracker, cancel, sorted,
    get activeCode() { return activeCode; }
  };
})();

function cancelActiveTicket() {
  if (Tickets.activeCode) Tickets.cancel(Tickets.activeCode).catch(() => {});
}

/* =========================================================
   DISPETCHER PANELI: navbat, ustuvorlik filtri, kartochka, holatlar
   ========================================================= */
const Dispatcher = (function () {
  let selected = null;
  let filter = "ALL";
  let lastSig = "";

  const P_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  function isClosed(t) { return t.status === "RESOLVED" || t.status === "CANCELLED"; }
  function visibleList() {
    // ochiq murojaatlar oldin, keyin ustuvorlik, keyin eng yangisi
    const list = Tickets.sorted(Tickets.all).sort((a, b) =>
      (isClosed(a) - isClosed(b)) || ((P_RANK[a.priority] ?? 9) - (P_RANK[b.priority] ?? 9)) || (a.createdAt < b.createdAt ? 1 : -1));
    return filter === "ALL" ? list : list.filter(t => t.priority === filter);
  }

  function renderFilter() {
    const counts = { ALL: 0, CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    Tickets.all.forEach(t => {
      if (t.status === "RESOLVED" || t.status === "CANCELLED") return;
      counts.ALL++; counts[t.priority] = (counts[t.priority] || 0) + 1;
    });
    $("dispBadge").textContent = counts.ALL;
    $("priorityFilter").innerHTML = ["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"].map(p => {
      const dot = p === "ALL" ? "" : `<span class="p-dot" style="background:${PRIORITY_META[p].color}"></span>`;
      const label = p === "ALL" ? "Barchasi" : p;
      return `<button class="filter-chip ${filter === p ? "active" : ""}" onclick="Dispatcher.setFilter('${p}')">${dot}<span>${label}</span> <b class="notranslate">${counts[p]}</b></button>`;
    }).join("");
  }

  function citizenLine(t) {
    if (!t.citizen) return "";
    if (t.citizen.hidden) return "🔒 Maxfiy signal — fuqaro shaxsi himoyalangan (O‘RQ-445)";
    const parts = [t.citizen.name, t.citizen.phone].filter(Boolean);
    return parts.length ? esc(parts.join(" • ")) : "Profil ma’lumotlari kiritilmagan";
  }

  function yandexLink(t) {
    if (t.lat == null || t.lng == null) return "";
    return `https://yandex.uz/maps/?pt=${encodeURIComponent(t.lng + "," + t.lat)}&z=17&l=map`;
  }

  function render() {
    const loginEl = $("dispLogin"), panel = $("dispPanel");
    const authed = Api.isDispatcher();
    loginEl.classList.toggle("hidden", authed);
    panel.classList.toggle("hidden", !authed);
    $("dispLogoutBtn").classList.toggle("hidden", !(Api.isServer() && authed));
    if (!authed) { $("dispBadge").textContent = "🔒"; return; }

    renderFilter();
    const list = visibleList();
    if (selected && !Tickets.all.has(selected)) selected = null;
    if (!selected && list[0]) selected = list[0].code;

    const q = $("dispatcherQueue");
    q.innerHTML = list.length ? list.map(t => {
      const pm = PRIORITY_META[t.priority] || PRIORITY_META.LOW;
      const st = Safe102Data.statusMeta(t.status);
      const d = t.desc || "";
      return `
      <div class="ticket-item ${t.code === selected ? "selected" : ""} ${t.priority === "CRITICAL" ? "critical" : ""}" id="q-${esc(t.code)}" data-code="${esc(t.code)}" onclick="Dispatcher.select(this.dataset.code, 'list')">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
          <b class="notranslate">${esc(t.code)}</b>
          <span class="tag ${pm.cls} notranslate"><span class="p-dot" style="background:${pm.color}"></span>${esc(t.priority)}</span>
        </div>
        <div style="font-size:13.5px;font-weight:700;margin-bottom:3px;">${esc(t.categoryName || t.category)} ${t.confidential ? "🔒" : ""}</div>
        <div style="font-size:12px;color:var(--text-sec);margin-bottom:6px;">${esc(d.slice(0, 90))}${d.length > 90 ? "…" : ""}</div>
        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-muted);">
          <span>Holat: <b>${esc(st ? st.label : t.status)}</b></span>
          <span>${esc(fmtTime(t.createdAt))}</span>
        </div>
      </div>`;
    }).join("") : `<div style="font-size:13px;color:var(--text-muted);">Bu filtr bo‘yicha murojaat yo‘q</div>`;

    MapView.update(list, selected);
    renderDetail();
  }

  function renderDetail() {
    const sel = Tickets.all.get(selected);
    const box = $("dispDetailBox");
    if (!sel) { $("dispSelectedCode").textContent = "—"; box.innerHTML = `<div style="color:var(--text-muted);">Murojaat tanlanmagan</div>`; return; }
    $("dispSelectedCode").textContent = sel.code;
    const link = yandexLink(sel);
    const ev = sel.evidence;
    const evNote = ev ? (ev.serverVerified ? (ev.match === false ? " ⚠️ mijoz xeshi mos kelmadi" : " ✓ server tasdiqlagan") : " (mijoz xeshi)") : "";
    const locked = sel.status === "CANCELLED";
    box.innerHTML = `
      <div style="margin-bottom:8px;">
        <b>Kategoriya:</b> ${esc(sel.categoryName || sel.category)} (${esc(sel.article)})<br/>
        <b>Manzil:</b> ${esc(sel.address || "—")} ${link ? `<a class="ext-link" href="${esc(link)}" target="_blank" rel="noopener noreferrer">🗺 Yandex Kartada ochish</a>` : ""}<br/>
        <b>Fuqaro:</b> ${citizenLine(sel)}<br/>
        <b>Vaqt:</b> ${esc(getUzTimestamp(sel.createdAt))}<br/>
        <b>Tavsif:</b> ${esc(sel.desc)}
      </div>
      <div style="padding:9px 11px;border-radius:11px;background:var(--input-bg);border:1px solid var(--glass-border);font-family:monospace;font-size:11px;word-break:break-all;margin-bottom:10px;">
        <b>SHA-256 Dalil Muhri:</b><br/><span class="notranslate">${esc(sel.hash || "Dalil fayli biriktirilmagan")}</span>${esc(evNote)}
      </div>
      <div style="font-size:12px;font-weight:700;color:var(--text-sec);">${locked ? "Fuqaro murojaatni bekor qilgan." : "Holatni yangilash (fuqaro trekeri bilan jonli sinxronlanadi):"}</div>
      <div class="status-actions">
        ${locked ? "" : STATUS_FLOW.map(s => `
          <button class="st-btn ${sel.status === s.key ? "active-st" : ""}" data-code="${esc(sel.code)}" onclick="Dispatcher.setStatus(this.dataset.code, '${s.key}')">${esc(s.label)}</button>
        `).join("")}
      </div>`;
  }

  function select(code, source) {
    selected = code;
    render();
    if (source === "map") {
      const el = document.getElementById("q-" + code);
      if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } else {
      MapView.focus(code);
    }
  }

  async function setStatus(code, status) {
    try {
      const t = await Api.updateStatus(code, status);
      Tickets.onServerEvent(Api.isServer() ? "dispatcher" : "demo", { type: "ticket", action: "updated", ticket: t });
      const meta = Safe102Data.statusMeta(status);
      showToast("🔄 " + code + " holati: " + (meta ? meta.label : status));
    } catch (e) {
      showToast("⚠️ " + e.message);
      if (e.status === 401) { Api.logoutDispatcher(); render(); }
    }
  }

  function setFilter(p) { filter = p; render(); }

  async function onShow() {
    if (Api.isServer() && Api.isDispatcher()) {
      const ok = await Api.checkDispatcher();
      if (ok && !Tickets.all.size) await Tickets.reload("dispatcher");
    }
    render();
    MapView.init();
    setTimeout(() => MapView.invalidate(), 60);
  }

  return { render, select, setStatus, setFilter, onShow, get selected() { return selected; } };
})();

async function dispatcherLogin() {
  const u = $("dispUser").value.trim();
  const p = $("dispPass").value;
  const err = $("dispLoginError");
  const btn = $("dispLoginBtn");
  err.textContent = "";
  if (!u || !p) { err.textContent = "Login va parolni kiriting"; return; }
  btn.disabled = true;
  try {
    await Api.loginDispatcher(u, p);
    $("dispPass").value = "";
    await Tickets.reload("dispatcher");
    Dispatcher.render();
    MapView.init();
    setTimeout(() => MapView.invalidate(), 60);
    showToast("✅ Dispetcher sifatida kirdingiz");
  } catch (e) {
    err.textContent = e.status === 429 ? e.message : (e.network ? "Server bilan aloqa yo‘q" : "Login yoki parol noto‘g‘ri");
  } finally {
    btn.disabled = false;
  }
}

function dispatcherLogout() {
  Api.logoutDispatcher();
  Tickets.all.clear();
  Dispatcher.render();
  showToast("⎋ Dispetcher panelidan chiqdingiz");
}
