/* =========================================================
   DASTUR HAQIDA: 7 SLAYDLI TAQDIMOT (Profil → «Dastur haqida»)
   Slayd matnlari statik (foydalanuvchi kiritmaydi).
   ========================================================= */
const slides = [
  {
    badge: "SLAYD 1 / 7 • MUAMMO VA DOLZARBLIK",
    title: "Safe 102 — Raqamli tezkor yordam",
    lead: "An’anaviy ovozli 102 liniyasi oddiy maslahat savollari bilan yuklangan, gapira olmaydigan xavfli vaziyatlarda esa fuqaro tezkor dalil va GPS yubora olmaydi.",
    html: `
      <div class="slide-grid">
        <div class="s-card"><div class="s-stat">30–40%</div><h4>Noprefil qo‘ng‘iroqlar</h4><p>102 operatorlariga tushadigan ko‘plab murojaatlar aslida huquqiy maslahat yoki profilaktika savollari.</p></div>
        <div class="s-card"><div class="s-stat">0%</div><h4>Ovozsiz aloqa</h4><p>Oilaviy zo‘ravonlik, bosqinchilik yoki eshitish/nutq nuqsoni holatida qo‘ng‘iroq qilish imkonsiz.</p></div>
        <div class="s-card"><div class="s-stat">SHA-256</div><h4>Dalil muammosi</h4><p>Oddiy chat yoki galereya rasmlari montaj shubhasi tufayli protsessual dalil kuchini yo‘qotadi.</p></div>
      </div>`
  },
  {
    badge: "SLAYD 2 / 7 • BO‘SHLIQ TAHLILI (GAP ANALYSIS)",
    title: "Nega aynan Safe 102? Mavjud tizimlardan farqi",
    lead: "Safe 102 mavjud 102 va murojaat.gov.uz ni takrorlamaydi — ular o‘rtasidagi tezkorlik va raqamli dalil bo‘shlig‘ini yopadi.",
    html: `
      <table class="slide-table">
        <thead><tr><th>Mezon</th><th>murojaat.gov.uz</th><th>Ovozli 102</th><th>Safe 102 (v2)</th></tr></thead>
        <tbody>
          <tr><td><b>Tezkorlik</b></td><td>Kunlar / haftalar</td><td>Soniyalar</td><td><b>Soniyalar (Jonli dispetcher)</b></td></tr>
          <tr><td><b>Gapirmasdan SOS</b></td><td>Yo‘q</td><td>Yo‘q</td><td><b>1 bosishda SOS (login talab qilinmaydi)</b></td></tr>
          <tr><td><b>Dalil + GPS</b></td><td>Oddiy fayl</td><td>Faqat ovoz</td><td><b>SHA-256 + UTC+5 + GPS muhri</b></td></tr>
          <tr><td><b>AI Saralash (Triage)</b></td><td>Yo‘q</td><td>Operator qo‘lda</td><td><b>Huquqiy AI + AI-to-102 kartochka</b></td></tr>
        </tbody>
      </table>`
  },
  {
    badge: "SLAYD 3 / 7 • YECHIM VA STRESS-UX",
    title: "Yagona iOS Liquid Glass + WCAG AAA Stress-UX",
    lead: "Kundalik foydalanishda ko‘zga yoqimli Och haki & To‘q ko‘k (va Tungi rejim) dizayni, favqulodda vaziyatda esa bitta katta tugma.",
    html: `
      <div class="slide-grid">
        <div class="s-card"><h4>3 Soniya Qoidasi</h4><p>6 ta tezkor kategoriya kartochkasi, ovozli kiritish va 1 bosishda aniq GPS koordinata.</p></div>
        <div class="s-card"><h4>Thumb-Zone Ergonomika</h4><p>Chap burchakda Profil/OneID, o‘ng burchakda Huquqiy AI va pastda bir qo‘lda boshqariladigan Floating Dock.</p></div>
        <div class="s-card"><h4>1 bosishda SOS</h4><p>Markazda katta qizil tugma: bosilgach «Sizga yordam yuborilmoqda» va «Bekor qilish». Login va yashirin kod talab qilinmaydi.</p></div>
      </div>`
  },
  {
    badge: "SLAYD 4 / 7 • HUQUQIY AI ARXITEKTURASI",
    title: "Huquqiy AI + PII Masking + AI-to-102 Avto-kartochka",
    lead: "Oddiy chatbot emas: gallyutsinatsiyasiz huquqiy maslahatchi va 102 dispetcherining aqlli saralash filtri.",
    html: `
      <div class="slide-grid">
        <div class="s-card"><h4>1. PII Masking (O‘RQ-547)</h4><p>Telefon, karta, JSHSHIR va pasport raqamlari tahlildan oldin avtomatik niqoblanadi.</p></div>
        <div class="s-card"><h4>2. Tekshirilgan moddalar bazasi</h4><p>Prototipda kalit so‘zlar (lotin, kirill, rus) bo‘yicha tasniflash; javob 4 qismli va har doim disclaimer bilan. Keyingi bosqich — lex.uz RAG.</p></div>
        <div class="s-card"><h4>3. AI-to-102 Avto-to‘ldirish</h4><p>1 bosishda kategoriya, ustuvorlik darajasi va taxminiy moddani 102 formasiga ko‘chiradi.</p></div>
      </div>`
  },
  {
    badge: "SLAYD 5 / 7 • HUQUQIY MUVOFIQLIK VA KIBERXAVFSIZLIK",
    title: "O‘zbekiston qonunchiligiga 100% mos dizayn",
    lead: "IIV va kiberxavfsizlik auditi asosida barcha kritik huquqiy nuqtalar yopildi.",
    html: `
      <div class="slide-grid">
        <div class="s-card"><h4>O‘RQ-445: Maxfiy Signal</h4><p>Anonim murojaat emas — OneID orqali ichki identifikatsiya qilingan, shaxsi sir saqlanadigan signal.</p></div>
        <div class="s-card"><h4>MJtK 199 &amp; JK 237</h4><p>Yolg‘on chaqiruvlarning oldini olish uchun majburiy rozilik, Rate-Limiting va Trust Score.</p></div>
        <div class="s-card"><h4>SHA-256 Chain of Custody</h4><p>Foto/video/audio yuklangan lahzasida kriptografik xesh + server vaqti + GPS bilan muhrlanadi.</p></div>
      </div>`
  },
  {
    badge: "SLAYD 6 / 7 • TEXNIK ARXITEKTURA & OFLAYN BARQARORLIK",
    title: "Jonli server, O‘RQ-547 ga mos saqlash va Offline SMS Fallback",
    lead: "Lift, yerto‘la yoki chekka hududda internet uzilsa ham Safe 102 aloqani uzmaydi.",
    html: `
      <div class="slide-grid">
        <div class="s-card"><h4>O‘RQ-547 (2026-yil mart tahriri)</h4><p>Majburiy lokal saqlash faqat biometrik, genetik va telekom abonent ma’lumotlariga tegishli — MyID biometrikasi faqat O‘zbekistonda. Boshqa ma’lumotlar belgilangan shartlarda chet elda ham saqlanishi mumkin.</p></div>
        <div class="s-card"><h4>Offline SMS Fallback</h4><p>Internet yo‘qligida <code>SAFE102|SOS|HASH|GPS|CRC16</code> paketi 102 SMS-shlyuziga uzatiladi.</p></div>
        <div class="s-card"><h4>Jonli Inspektor Paneli</h4><p>Node.js + WebSocket + PostgreSQL: dispetcher va fuqaro ekranlari real vaqtda sinxron.</p></div>
      </div>`
  },
  {
    badge: "SLAYD 7 / 7 • PILOT REJA VA KUTILAYOTGAN NATIJA",
    title: "30 kunlik Toshkent tuman Pilot dasturi",
    lead: "1 ta tuman IIO FMB va 5 ta mahalla profilaktika inspektori bilan bosqichma-bosqich joriy etish.",
    html: `
      <div class="slide-grid">
        <div class="s-card"><div class="s-stat">-35%</div><h4>102 yuklama qisqarishi</h4><p>Huquqiy AI oddiy maslahat qo‘ng‘iroqlarini o‘ziga oladi.</p></div>
        <div class="s-card"><div class="s-stat">2.4x</div><h4>Tezroq lokatsiya</h4><p>Manzilni og‘zaki tushuntirish o‘rniga aniq GPS nuqta.</p></div>
        <div class="s-card"><div class="s-stat">100%</div><h4>Shaffof treking</h4><p>Fuqaro murojaatdan ijrogacha har bir bosqichni real vaqtda ko‘radi.</p></div>
      </div>`
  }
];

let currentSlide = 0;
function renderSlide() {
  const s = slides[currentSlide];
  $("slideContainer").innerHTML = `
    <div class="slide-meta">
      <span class="slide-badge">${s.badge}</span>
      <span class="tag tag-blue">Safe 102 • Hakaton v3</span>
    </div>
    <h1 class="slide-title">${s.title}</h1>
    <p class="slide-lead">${s.lead}</p>
    ${s.html}
  `;
  $("slideDots").innerHTML = slides.map((_, i) =>
    `<span class="dot ${i === currentSlide ? "active" : ""}" onclick="goSlide(${i})"></span>`
  ).join("");
}
function nextSlide() { currentSlide = (currentSlide + 1) % slides.length; renderSlide(); }
function prevSlide() { currentSlide = (currentSlide - 1 + slides.length) % slides.length; renderSlide(); }
function goSlide(i) { currentSlide = i; renderSlide(); }
document.addEventListener("keydown", e => {
  if (!$("view-about").classList.contains("active")) return;
  if (e.key === "ArrowRight") nextSlide();
  if (e.key === "ArrowLeft") prevSlide();
});
