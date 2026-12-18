"use strict";
/* PostgreSQL store (pg). Ma'lumot JSONB ustunida, kalit maydonlar alohida indekslangan. */
const { Pool } = require("pg");

function createPgStore(databaseUrl, { ssl = false } = {}) {
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: ssl ? { rejectUnauthorized: false } : undefined,
    max: 10
  });
  const row = (r) => (r ? r.data : null);
  return {
    kind: "postgres",
    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS tickets (
          code TEXT PRIMARY KEY,
          owner_id TEXT,
          created_at TIMESTAMPTZ NOT NULL,
          data JSONB NOT NULL
        );
        CREATE INDEX IF NOT EXISTS tickets_owner_idx ON tickets (owner_id);
        CREATE INDEX IF NOT EXISTS tickets_created_idx ON tickets (created_at DESC);
        CREATE TABLE IF NOT EXISTS evidence (
          id TEXT PRIMARY KEY,
          owner_id TEXT,
          data JSONB NOT NULL
        );
        CREATE SEQUENCE IF NOT EXISTS ticket_seq START 4790;
      `);
    },
    async close() { await pool.end(); },
    async nextSeq() {
      const r = await pool.query("SELECT nextval('ticket_seq') AS n");
      return Number(r.rows[0].n);
    },
    async setSeqAtLeast(n) {
      await pool.query("SELECT setval('ticket_seq', GREATEST($1::bigint, (SELECT last_value FROM ticket_seq)))", [n]);
    },
    async countTickets() {
      const r = await pool.query("SELECT count(*)::int AS c FROM tickets");
      return r.rows[0].c;
    },
    async listTickets({ ownerId } = {}) {
      const r = ownerId
        ? await pool.query("SELECT data FROM tickets WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 500", [ownerId])
        : await pool.query("SELECT data FROM tickets ORDER BY created_at DESC LIMIT 500");
      return r.rows.map(row);
    },
    async getTicket(code) {
      const r = await pool.query("SELECT data FROM tickets WHERE code = $1", [code]);
      return row(r.rows[0]);
    },
    async insertTicket(t) {
      await pool.query("INSERT INTO tickets (code, owner_id, created_at, data) VALUES ($1, $2, $3, $4)", [t.code, t.ownerId, t.createdAt, t]);
      return t;
    },
    async updateTicket(code, patch) {
      const r = await pool.query("UPDATE tickets SET data = data || $2::jsonb WHERE code = $1 RETURNING data", [code, JSON.stringify(patch)]);
      return row(r.rows[0]);
    },
    async getUser(id) {
      const r = await pool.query("SELECT data FROM users WHERE id = $1", [id]);
      return row(r.rows[0]);
    },
    async saveUser(u) {
      await pool.query("INSERT INTO users (id, data) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data", [u.id, u]);
      return u;
    },
    async saveEvidence(e) {
      await pool.query("INSERT INTO evidence (id, owner_id, data) VALUES ($1, $2, $3)", [e.id, e.ownerId, e]);
      return e;
    },
    async getEvidence(id) {
      const r = await pool.query("SELECT data FROM evidence WHERE id = $1", [id]);
      return row(r.rows[0]);
    }
  };
}
module.exports = { createPgStore };
