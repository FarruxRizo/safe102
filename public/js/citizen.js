/* =========================================================
   BOSH SAHIFA: kategoriyalar, forma, ovozli kiritish, GPS, yuborish, profil
   ========================================================= */
const categories = Safe102Data.CATEGORIES;
let selectedCategory = categories[0];

const Citizen = (function () {
  let coords = { lat: Safe102Data.TASHKENT_CENTER.lat, lng: Safe102Data.TASHKENT_CENTER.lng, real: false };
  function coordsText() { return coords.lat.toFixed(6) + ", " + coords.lng.toFixed(6); }
  function setCoords(lat, lng, real) {
    coords = { lat, lng, real: !!real };
    const el = $("reportCoords");
    if (el) el.textContent = coordsText() + (real ? "" : " (demo)");
  }
  function get() { return coords; }

  /** GPS: 3 soniyalik cheklov bilan joriy joylashuv (topilmasa — null) */
  function locate(timeoutMs) {
    return new Promise(resolve => {
      if (!navigator.geolocation) return resolve(null);
      let done = false;
      const t = setTimeout(() => { if (!done) { done = true; resolve(null); } }, timeoutMs || 3000);
      navigator.geolocation.getCurrentPosition(
        pos => { if (done) return; done = true; clearTimeout(t); resolve({ lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) }); },
        () => { if (done) return; done = true; clearTimeout(t); resolve(null); },
        { enableHighAccuracy: true, maximumAge: 30000, timeout: timeoutMs || 3000 }
      );
    });
  }
  return { coordsText, setCoords, get, locate };
})();

function renderCategories() {
  $("catGrid").innerHTML = categories.map(c => `
    <button type="button" class="cat-card ${selectedCategory.id === c.id ? "selected" : ""}" data-cat="${c.id}" onclick="selectCategory(this.dataset.cat)">
      <span class="c-ico">${c.ico}</span>
      <span class="c-name">${esc(c.name)}</span>
      <span class="c-sub">${esc(c.sub)}</span>
    </button>
  `).join("");
  const pTag = $("selectedPriorityTag");
  const mapP = {
    LOW: ["PAST USTUVORLIK", "tag-green"],
    MEDIUM: ["O‘RTA USTUVORLIK", "tag-amber"],
    HIGH: ["YUQORI USTUVORLIK", "tag-red"]
  };
  pTag.textContent = mapP[selectedCategory.priority][0];
  pTag.className = "tag " + mapP[selectedCategory.priority][1];
}
function selectCategory(id) {
  selectedCategory = categories.find(c => c.id === id) || categories[0];
  renderCategories();
}

function updateSubmitState() {
  $("submitReportBtn").disabled = !$("legalConsent").checked;
}

async function detectLocation() {
  const pos = await Citizen.locate(5000);
  if (pos) {
    Citizen.setCoords(pos.lat, pos.lng, true);
    $("reportAddress").value = `Aniqlangan GPS (${pos.lat}, ${pos.lng})`;
    showToast("📍 GPS koordinata yangilandi");
  } else {
    Citizen.setCoords(Safe102Data.TASHKENT_CENTER.lat, Safe102Data.TASHKENT_CENTER.lng, false);
    $("reportAddress").value = "Toshkent sh., Mirzo Ulug‘bek tumani";
    showToast("📍 Toshkent demo GPS o‘rnatildi");
  }
}

function startVoiceInput() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = $("voiceBtn");
  const demoText = "Qo‘shni xonadonda tungi soat 01:30 da baland shovqin va janjal ovozi eshitilmoqda.";
  if (SpeechRec) {
    const rec = new SpeechRec();
    rec.lang = (window.I18N && I18N.lang === "ru") ? "ru-RU" : "uz-UZ";
    btn.textContent = "🔴 Tinglanmoqda...";
    rec.onresult = e => {
      $("reportDesc").value = e.results[0][0].transcript;
      btn.textContent = "🎙 Ovozli yozish";
      showToast("🎙 Ovoz matnga o‘girildi");
    };
    rec.onerror = () => {
      btn.textContent = "🎙 Ovozli yozish";
      $("reportDesc").value = demoText;
      showToast("🎙 Demo ovozli matn kiritildi");
    };
    rec.onend = () => { btn.textContent = "🎙 Ovozli yozish"; };
    rec.start();
  } else {
    $("reportDesc").value = demoText;
    showToast("🎙 Demo ovozli kiritish bajarildi");
  }
}

let submitting = false;
async function submitReport() {
  if (submitting) return;
  const btn = $("submitReportBtn");
  const c = Citizen.get();
  const payload = {
    category: selectedCategory.id,
    desc: $("reportDesc").value.trim().slice(0, 1000),
    address: $("reportAddress").value.trim().slice(0, 200),
    lat: c.lat, lng: c.lng,
    confidential: $("formConfidential").checked
  };
  if (currentEvidence) {
    if (currentEvidence.server && currentEvidence.server.id) payload.evidenceId = currentEvidence.server.id;
    else payload.clientHash = currentEvidence.sha256;
  }
  submitting = true;
  btn.disabled = true;
  try {
    const t = await Api.createTicket(payload);
    Tickets.addLocal(t);
    Dispatcher.render();
    $("reportDesc").value = "";
    $("aiPrefillBadge").style.display = "none";
    clearEvidence();
    showToast(`✅ ${t.code} dispetcherga yuborildi`);
  } catch (e) {
    if (e.status === 429) showToast("⏳ " + e.message);
    else if (e.network) showToast("⚠️ Internet yo‘q. Shoshilinch bo‘lsa — SOS yoki 102 ga qo‘ng‘iroq qiling");
    else showToast("⚠️ " + e.message);
  } finally {
    submitting = false;
    updateSubmitState();
  }
}

/* ---------- Profil ---------- */
function renderProfile() {
  const me = Api.me || {};
  const name = me.name || "Fuqaro";
  $("profileName").textContent = name;
  $("profilePhone").textContent = me.phone || "Telefon kiritilmagan";
  $("profileNameInput").value = me.name || "";
  $("profilePhoneInput").value = me.phone || "";
  $("profileIdTag").textContent = Api.isServer() && me.id ? "ID " + me.id.slice(0, 8) : "Demo";
  const initials = (me.name || "").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "👤";
  $("profileAvatar").textContent = initials;
  $("topAvatar").textContent = initials;
}
async function saveProfile() {
  const name = $("profileNameInput").value.trim();
  const phone = $("profilePhoneInput").value.trim();
  if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) { showToast("⚠️ Telefon formati noto‘g‘ri"); return; }
  try {
    await Api.saveProfile({ name, phone });
    renderProfile();
    showToast("💾 Profil saqlandi");
  } catch (e) {
    showToast("⚠️ " + e.message);
  }
}
