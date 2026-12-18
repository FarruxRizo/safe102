# Safe 102 — Raqamli tezkor yordam (v3)

O‘zbekistondagi **102 (politsiya) xizmati** uchun raqamli tezkor yordam veb-ilovasining hakaton prototipi: onlayn murojaat, bir bosishda SOS, jonli dispetcher paneli va huquqiy AI maslahatchi.

> ⚠️ Prototip. Barcha namuna murojaatlar, ismlar («Namunaviy Fuqaro #01» va h.k.), telefonlar (`+998 00 …`) va xodimlar **to‘qima**. OneID/MyID va FaceID — simulyatsiya. Huquqiy AI javoblari dastlabki ma’lumot bo‘lib, rasmiy yuridik xulosa o‘rnini bosmaydi.

## Muammo

- Ovozli 102 liniyasi oddiy maslahat savollari bilan yuklangan.
- Gapira olmaydigan xavfli vaziyatda (oilaviy zo‘ravonlik, bosqinchilik, nutq/eshitish nuqsoni) qo‘ng‘iroq qilish imkonsiz.
- Fuqaro manzilni og‘zaki tushuntiradi; rasm/video dalillar montaj shubhasi tufayli kuchsizlanadi.
- Fuqaro murojaatidan keyin nima bo‘layotganini ko‘rmaydi.

## Yechim

| Funksiya | Qisqacha |
|---|---|
| **Bosh sahifa** | 6 kategoriyali onlayn 102 murojaati, ovozli kiritish (Web Speech API), GPS, SHA-256 dalil muhri, maxfiy signal, jonli murojaat trekeri (bekor qilish bilan) |
| **SOS** | «Yordam uchun» + katta qizil tugma → «Sizga yordam yuborilmoqda» + «Bekor qilish». Login talab qilinmaydi. Internet bo‘lmasa signal qurilmada saqlanadi, SMS zaxira paketi ko‘rsatiladi va avtomatik qayta yuboriladi |
| **Dispetcher paneli** | Login, jonli navbat (WebSocket), ustuvorlik filtri, holat oqimi (Qabul qilindi → Biriktirildi → Yo‘lda → Joyida → Yakunlandi), xarita (Yandex / Leaflet+OSM / oflayn sxema), ro‘yxat ↔ marker bog‘lanishi, to‘liq ekran, «Yandex Kartada ochish» |
| **Huquqiy AI** | Kalit so‘zlar bo‘yicha tasniflash (o‘zbek lotin/kirill, rus). Har javob 4 qismli: sodda tushuntirish, qonuniy asos, «Hozir nima qilish kerak?», «102 ga murojaat to‘ldirish». PII (telefon, karta, JSHSHIR, pasport) tahlildan oldin niqoblanadi |
| **Profil** | Ism/telefon, maxfiy signal, tungi rejim, SMS zaxira, «Dastur haqida» (7 slaydli taqdimot) |
| **Til** | O‘zb / Ўзб / Рус — kirill lotin matndan avtomatik transliteratsiya qilinadi, rus — asosiy interfeys lug‘ati |
| **PWA** | Telefonga o‘rnatiladi; statik fayllar oflayn ishlaydi |

## Texnologiyalar

| Qatlam | Texnologiya |
|---|---|
| Frontend | HTML + CSS (iOS Liquid Glass) + Vanilla JS, oddiy `<script>`lar, framework’siz |
| Xarita | Yandex Maps JS API 2.1 (kalit bo‘lsa) → Leaflet 1.9.4 + OpenStreetMap → oflayn SVG sxema |
| Kriptografiya | Web Crypto SHA-256 (+ oflayn JS zaxira), serverda `node:crypto` |
| Backend | Node.js 18+, Express 4, `ws` (WebSocket) |
| Baza | PostgreSQL (`pg`); `DATABASE_URL` bo‘lmasa — xotiradagi store (bir xil interfeys) |
| Autentifikatsiya | HMAC-SHA256 bilan imzolangan tokenlar (`TOKEN_SECRET`) |
| PWA | `manifest.webmanifest`, service worker (statik — cache-first, `/api` — network-only) |
| Test | `node --test` (API, WebSocket, PII, AI tasniflash, transliteratsiya), Playwright (`scripts/e2e.js`) |

## Arxitektura

```mermaid
flowchart LR
  subgraph Brauzer["Brauzer / PWA"]
    F["Fuqaro: Bosh sahifa, SOS, Profil, Huquqiy AI"]
    D["Dispetcher paneli: navbat + xarita"]
    SW["Service worker (statik kesh)"]
    OB["SOS outbox (localStorage)"]
  end
  subgraph Server["Node.js server"]
    API["Express REST /api/*"]
    WS["WebSocket /ws"]
    RL["Validatsiya, rate limit, CSP"]
  end
  DB[("PostgreSQL yoki xotira store")]
  MAP["Yandex Maps / OSM plitalari"]

  F -- "HTTPS: murojaat, SOS, dalil" --> API
  D -- "HTTPS: holat o‘zgarishi" --> API
  API --> RL --> DB
  API -- "hodisa" --> WS
  WS -- "dispetcherga hammasi" --> D
  WS -- "fuqaroga faqat o‘zinikisi" --> F
  F -. "internet yo‘q" .-> OB -. "qayta urinish / SMS 102" .-> API
  D --> MAP
```

Server topilmasa (GitHub Pages, faylni to‘g‘ridan-to‘g‘ri ochish) ilova **Demo rejim**da ishlaydi: barcha ma’lumotlar brauzerda, dispetcher paneli loginsiz ochiladi. Topbarda rejim belgisi: «Jonli server» / «Demo rejim».

### Fayl tuzilmasi

```
public/
  index.html            — sahifa tuzilmasi
  css/style.css         — dizayn (kunduzgi: #E7E3D0 + #0F2747, tungi rejim)
  js/config.js          — mijoz konfiguratsiyasi (serverda env dan dinamik)
  js/data.js            — kategoriyalar, holatlar, 30 ta to‘qima namuna (server bilan umumiy)
  js/core.js            — esc(), tema, navigatsiya, drawer’lar
  js/i18n.js            — O‘zb / Ўзб / Рус
  js/slides.js          — «Dastur haqida» taqdimoti
  js/crypto.js          — SHA-256 dalil muhri
  js/legal-ai.js        — Huquqiy AI + PII masking (server testlari bilan umumiy)
  js/api.js             — server/demo rejim, tokenlar, WebSocket
  js/tickets.js         — fuqaro trekeri, dispetcher navbati
  js/map.js             — Yandex / Leaflet / oflayn xarita
  js/citizen.js         — murojaat formasi, GPS, ovoz, profil
  js/sos.js             — SOS oqimi, outbox, SMS zaxira
  js/app.js             — ishga tushirish
  manifest.webmanifest, sw.js, icons/
server/
  index.js, app.js, auth.js, config.js, validate.js, ratelimit.js
  store/memory.js, store/postgres.js
test/                   — node --test
scripts/e2e.js          — Playwright brauzer tekshiruvi
```

Xavfsizlik qoidasi: foydalanuvchi matni HTML ga **faqat `esc()` orqali** tushadi.

## Lokal ishga tushirish

Talab: Node.js 18+.

```bash
npm install
```

```bash
npm start
```

Brauzerda: http://localhost:3000 . Ikki oynada sinab ko‘ring: birida fuqaro (Bosh sahifa / SOS), ikkinchisida **Dispetcher** — o‘zgarishlar real vaqtda sinxron.

**Demo dispetcher:** foydalanuvchi `dispetcher`, parol `safe102-demo` (faqat demo uchun — production’da `DISPATCHER_PASSWORD` ni albatta o‘zgartiring).

PostgreSQL bilan:

```bash
DATABASE_URL=postgresql://user:parol@localhost:5432/safe102 npm start
```

Jadvallar avtomatik yaratiladi; baza bo‘sh bo‘lsa 30 ta to‘qima murojaat qo‘shiladi.

Serversiz (demo): `public/index.html` ni brauzerda oching yoki `public/` papkasini istalgan statik hostingga (GitHub Pages) joylang.

### Testlar

```bash
npm test
```

Brauzer tekshiruvi (server ishlab turgan bo‘lishi kerak, Playwright o‘rnatilgan bo‘lsin):

```bash
BASE=http://localhost:3000 node scripts/e2e.js
```

U tekshiradi: Bosh sahifa standart ko‘rinish, dispetcher login, ikki oynada jonli sinxron, holat → treker, SOS oqimi va bekor qilish, maxfiy signal, oflayn SOS + SMS paketi, xarita markerlari va filtr, tungi rejim, tillar, mobil 390px, Huquqiy AI, XSS.

## Muhit o‘zgaruvchilari

| O‘zgaruvchi | Standart | Tavsif |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `DATABASE_URL` | — | PostgreSQL ulanish satri. Bo‘sh bo‘lsa — xotira store |
| `PGSSL` | `0` | `1` — SSL bilan ulanish (tashqi baza) |
| `TOKEN_SECRET` | tasodifiy | Token imzolash kaliti. Production’da majburiy (bo‘lmasa qayta ishga tushganda tokenlar bekor bo‘ladi) |
| `DISPATCHER_USER` | `dispetcher` | Dispetcher logini |
| `DISPATCHER_PASSWORD` | `safe102-demo` | Dispetcher paroli |
| `YANDEX_MAPS_API_KEY` | — | Yandex Maps 2.1 kaliti; bo‘sh bo‘lsa Leaflet + OSM |
| `TRUST_PROXY` | `0` | Reverse proxy ortida `1` (rate limit to‘g‘ri IP bo‘yicha) |
| `SEED_DEMO_DATA` | `1` | `0` — namuna murojaatlarni qo‘shmaslik |

## API

Barcha himoyalangan so‘rovlar: `Authorization: Bearer <token>`.

| Metod | Yo‘l | Kim | Tavsif |
|---|---|---|---|
| GET | `/api/health` | hamma | Server holati (`mode: "server"`) |
| POST | `/api/auth/citizen` | hamma | Anonim qurilma tokeni (`{token}` yuborilsa — qayta tasdiqlanadi) |
| POST | `/api/auth/dispatcher` | hamma | `{username, password}` → dispetcher tokeni. 15 daqiqada 5 ta noto‘g‘ri urinish → 429 |
| GET | `/api/me` | token | Joriy foydalanuvchi |
| PATCH | `/api/me` | fuqaro | `{name, phone}` — profil |
| GET | `/api/tickets` | token | Fuqaro — faqat o‘ziniki, dispetcher — hammasi |
| POST | `/api/tickets` | fuqaro | `{category, desc, address, lat, lng, confidential, evidenceId?, clientHash?}`. 20 soniyada 1 ta |
| POST | `/api/sos` | **tokensiz ham** | `{lat?, lng?, address?, clientId?}` → CRITICAL murojaat (+ yangi token). 10 daqiqada 3 ta |
| POST | `/api/tickets/:code/cancel` | faqat egasi | Bekor qilish (boshqalar — 403, yopilgan — 409) |
| PATCH | `/api/tickets/:code/status` | dispetcher | `{status}`: `RECEIVED`, `DISPATCHED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED` |
| POST | `/api/evidence` | fuqaro | Xom fayl (≤10 MB), sarlavhalar `X-File-Name`, `X-Client-SHA256`. Server SHA-256 ni o‘zi hisoblaydi va solishtiradi (`match`) |
| WS | `/ws?token=…` | token | `{"type":"ticket","action":"created"|"updated","ticket":{…}}` — dispetcherga hammasi, fuqaroga faqat o‘zinikisi |

Validatsiya: kategoriya ro‘yxati, tavsif ≤1000 belgi, manzil ≤200, koordinata O‘zbekiston oralig‘ida, status qiymatlari. Xavfsizlik sarlavhalari: CSP (`self` + cdnjs + Yandex + OSM plitalari), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`. Maxfiy signal yoqilgan murojaatda dispetcherga fuqaro ismi va telefoni **yuborilmaydi**.

## Render.com ga bepul deploy

1. Loyihani GitHub’ga yuklang (`render.yaml` ildizda bo‘lsin).
2. https://dashboard.render.com → **New** → **Blueprint** → repozitoriyani tanlang.
3. Render `render.yaml` ni o‘qib, ikkita resurs yaratadi: `safe102` (Node web service, free) va `safe102-db` (PostgreSQL, free). `TOKEN_SECRET` avtomatik yaratiladi.
4. So‘ralganda `DISPATCHER_PASSWORD` ni kiriting (ixtiyoriy: `YANDEX_MAPS_API_KEY`).
5. Deploy tugagach `https://safe102-xxxx.onrender.com/api/health` → `{"ok":true,...}`.

Eslatmalar: free web service 15 daqiqa faolsizlikdan keyin uxlaydi (birinchi so‘rov ~30–60 soniya); Render’ning free PostgreSQL bazasi cheklangan muddatga beriladi — demo uchun yetarli, uzoq muddat uchun pullik rejaga o‘ting.

## Huquqiy asoslar (prototipda ishlatilgan)

MJtK 192 (tungi shovqin), MJtK 183 va JK 277 (bezorilik), MJtK 59-2, JK 126-1, O‘RQ-561 (oilaviy zo‘ravonlik, himoya orderi), JK 168/169 (firibgarlik/o‘g‘irlik), JK 166 (talonchilik), JK 164 (bosqinchilik), JK 139/140 (tuhmat/haqorat), FK 192–194 (topilma), JK 237 (yolg‘on xabar), MJtK 137 (YTH joyidan ketib qolish: jarima, 2 yilgacha haydovchilik huquqidan mahrum qilish yoki 15 sutkagacha qamoq), JK 266 (jarohat/o‘lim bilan YTH). Yangi modda qo‘shishdan oldin lex.uz dan tekshiring.

**Ma’lumotlar lokalizatsiyasi (O‘RQ-547, 2026-yil mart tahriri):** majburiy ravishda O‘zbekistonda saqlash faqat biometrik, genetik ma’lumotlar va telekom abonent ma’lumotlariga tegishli (MyID biometrikasi — faqat O‘zbekistonda); boshqa shaxsiy ma’lumotlar belgilangan shartlarda chet elda ham saqlanishi mumkin.

## Ranglar va rejimlar

- **Kunduzgi rejim:** och haki (`#E7E3D0` / `#F7F5EB`) va to‘q ko‘k (`#0F2747` / `#1B3B6F`).
- **Tungi rejim:** topbardagi `🌙 / ☀️` tugmasi yoki Profil → Sozlamalar (tanlov `localStorage` da saqlanadi).
