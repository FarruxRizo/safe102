"use strict";
/* Safe 102 serverini ishga tushirish: `npm start` */
const { loadConfig } = require("./config");
const { createStore } = require("./store");
const { createApp, seedIfEmpty } = require("./app");

async function main() {
  const config = loadConfig();
  const store = createStore(config);
  await store.init();
  if (config.seed) {
    const n = await seedIfEmpty(store);
    if (n) console.log(`[safe102] Bo‘sh bazaga ${n} ta to‘qima namuna murojaat qo‘shildi`);
  }
  const { server, close } = createApp({ config, store });
  server.listen(config.port, () => {
    console.log(`[safe102] Server: http://localhost:${config.port}  (store: ${store.kind})`);
  });
  const stop = async () => { await close().catch(() => {}); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((e) => { console.error("[safe102] Ishga tushmadi:", e); process.exit(1); });
