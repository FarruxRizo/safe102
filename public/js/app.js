/* =========================================================
   APP: ishga tushirish tartibi
   ========================================================= */
(async function boot() {
  // 1. Statik UI — server javobini kutmasdan darhol ishlaydi
  renderCategories();
  renderSlide();
  syncConfidential(store.get("safe102_confidential", false));
  $("smsFallbackToggle").checked = smsFallbackEnabled();
  Citizen.setCoords(Safe102Data.TASHKENT_CENTER.lat, Safe102Data.TASHKENT_CENTER.lng, false);
  I18N.init();

  const hash = (location.hash || "").replace("#", "");
  if (hash === "sos" || hash === "dispatcher" || hash === "about") switchView(hash);

  // 2. Rejimni aniqlash: Jonli server yoki Demo
  const mode = await Api.detect();
  const badge = $("modeBadge");
  badge.textContent = mode === "server" ? "Jonli server" : "Demo rejim";
  badge.className = "tag mode-badge " + (mode === "server" ? "tag-green" : "tag-amber");
  badge.title = mode === "server" ? "Ma’lumotlar serverda, ekranlar jonli sinxron" : "Server topilmadi — barcha ma’lumotlar faqat shu brauzerda";

  // 3. Fuqaro: jimgina anonim qurilma tokeni
  try { await Api.ensureCitizen(); } catch (e) { console.warn("[app] citizen auth:", e.message); }
  renderProfile();
  await Tickets.reload("citizen");
  if (mode === "server") {
    Api.connect("citizen");
    if (await Api.checkDispatcher()) { Api.connect("dispatcher"); await Tickets.reload("dispatcher"); }
  } else {
    await Tickets.reload("demo");
  }
  Dispatcher.render();
  if (currentView === "dispatcher") Dispatcher.onShow();

  // 4. Yuborilmay qolgan SOS signallarini tiklash
  Sos.resume();

  // 5. PWA service worker (faqat http/https da)
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(e => console.warn("[sw]", e.message));
  }
})();
