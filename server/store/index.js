"use strict";
const { createMemoryStore } = require("./memory");

function createStore(config) {
  if (config.databaseUrl) {
    const { createPgStore } = require("./postgres");
    return createPgStore(config.databaseUrl, { ssl: config.pgSsl });
  }
  return createMemoryStore();
}
module.exports = { createStore, createMemoryStore };
