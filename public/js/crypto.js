/* =========================================================
   SHA-256 DALIL MUHRI (Web Crypto API + oflayn zaxira algoritmi)
   ========================================================= */
function sha256Fallback(bytes) {
  const K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const l = bytes.length;
  const bitLen = l * 8;
  const paddedLen = (((l + 9) + 63) >> 6) << 6;
  const msg = new Uint8Array(paddedLen);
  msg.set(bytes);
  msg[l] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let i = 0; i < paddedLen; i += 64) {
    for (let j = 0; j < 16; j++) w[j] = view.getUint32(i + j * 4, false);
    for (let j = 16; j < 64; j++) {
      const s0 = ((w[j-15]>>>7)|(w[j-15]<<25)) ^ ((w[j-15]>>>18)|(w[j-15]<<14)) ^ (w[j-15]>>>3);
      const s1 = ((w[j-2]>>>17)|(w[j-2]<<15)) ^ ((w[j-2]>>>19)|(w[j-2]<<13)) ^ (w[j-2]>>>10);
      w[j] = (w[j-16] + s0 + w[j-7] + s1) >>> 0;
    }
    let [a,b,c,d,e,f,g,h] = H;
    for (let j = 0; j < 64; j++) {
      const S1 = ((e>>>6)|(e<<26)) ^ ((e>>>11)|(e<<21)) ^ ((e>>>25)|(e<<7));
      const ch = (e & f) ^ ((~e) & g);
      const t1 = (h + S1 + ch + K[j] + w[j]) >>> 0;
      const S0 = ((a>>>2)|(a<<30)) ^ ((a>>>13)|(a<<19)) ^ ((a>>>22)|(a<<10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H = [(H[0]+a)>>>0,(H[1]+b)>>>0,(H[2]+c)>>>0,(H[3]+d)>>>0,(H[4]+e)>>>0,(H[5]+f)>>>0,(H[6]+g)>>>0,(H[7]+h)>>>0];
  }
  return H.map(x => x.toString(16).padStart(8, "0")).join("");
}

async function computeSha256(arrayBuffer) {
  if (window.crypto && window.crypto.subtle) {
    try {
      const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuffer);
      return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, "0")).join("");
    } catch (_) {}
  }
  return sha256Fallback(new Uint8Array(arrayBuffer));
}

function bytesToHex(buf) {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

/* Joriy muhrlangan dalil: { name, size, sha256, timestamp, gps, blob, server: {...}|null } */
let currentEvidence = null;

async function hashUploadedFile(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { showToast("⚠️ Fayl 10 MB dan katta"); input.value = ""; return; }
  const buf = await file.arrayBuffer();
  const hex = await computeSha256(buf);
  await sealEvidence(file.name, file.size, hex, file);
}
async function hashDemoPhoto() {
  const payload = new TextEncoder().encode("SAFE102-DEMO-EVIDENCE-" + Date.now() + "-" + Citizen.coordsText());
  const hex = await computeSha256(payload.buffer);
  await sealEvidence("voqea_joyi_camera_01.jpg", payload.byteLength, hex, new Blob([payload], { type: "image/jpeg" }));
}

async function sealEvidence(name, size, hex, blob) {
  currentEvidence = { name, size, sha256: hex, timestamp: getUzTimestamp(), gps: Citizen.coordsText(), blob, server: null };
  renderEvidence();
  showToast("🔐 SHA-256 dalil muhri yaratildi");
  if (Api.isServer()) {
    try {
      const r = await Api.uploadEvidence(blob, name, hex);
      if (currentEvidence && currentEvidence.sha256 === hex) {
        currentEvidence.server = r.evidence;
        renderEvidence();
      }
    } catch (e) {
      if (currentEvidence) currentEvidence.serverError = e.message || "Yuklab bo‘lmadi";
      renderEvidence();
    }
  }
}

function renderEvidence() {
  const out = $("hashOutput");
  const ev = currentEvidence;
  if (!ev) { out.classList.remove("visible"); out.innerHTML = ""; return; }
  let serverLine = "";
  if (ev.server) {
    serverLine = ev.server.match === false
      ? `<div style="color:var(--danger);font-weight:800;">⚠️ Server xeshi mos kelmadi: ${esc(ev.server.sha256)}</div>`
      : `<div style="color:var(--success);font-weight:700;">✓ Server mustaqil hisobladi va tasdiqladi (${esc(fmtTime(ev.server.receivedAt))})</div>`;
  } else if (ev.serverError) {
    serverLine = `<div style="color:var(--badge-amber-fg);">⚠️ Serverga yuklanmadi: ${esc(ev.serverError)} — mijoz xeshi yuboriladi</div>`;
  } else if (Api.isServer()) {
    serverLine = `<div style="color:var(--text-muted);">⏳ Serverga yuklanmoqda...</div>`;
  }
  out.classList.add("visible");
  out.innerHTML = `
    <div style="color:var(--success);font-weight:800;margin-bottom:4px;">✓ DALIL MUHRLANDI (O‘ZGARMAS)</div>
    <div><b>Fayl:</b> <span class="notranslate">${esc(ev.name)}</span> (${Math.max(1, Math.round(ev.size / 1024))} KB)</div>
    <div><b>SHA-256:</b> <span class="notranslate">${esc(ev.sha256)}</span></div>
    <div><b>Vaqt:</b> ${esc(ev.timestamp)} | <b>GPS:</b> <span class="notranslate">${esc(ev.gps)}</span></div>
    ${serverLine}
  `;
}

function clearEvidence() {
  currentEvidence = null;
  const f = $("evidenceFile");
  if (f) f.value = "";
  renderEvidence();
}
