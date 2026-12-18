"use strict";
/* Xotiradagi store — PostgreSQL store bilan bir xil interfeys */
function createMemoryStore() {
  const tickets = new Map();
  const users = new Map();
  const evidence = new Map();
  let seq = 4790;
  const clone = (o) => (o ? JSON.parse(JSON.stringify(o)) : null);
  return {
    kind: "memory",
    async init() {},
    async close() {},
    async nextSeq() { return seq++; },
    async setSeqAtLeast(n) { if (seq < n) seq = n; },
    async countTickets() { return tickets.size; },
    async listTickets({ ownerId } = {}) {
      let list = [...tickets.values()];
      if (ownerId) list = list.filter((t) => t.ownerId === ownerId);
      return list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).map(clone);
    },
    async getTicket(code) { return clone(tickets.get(code)); },
    async insertTicket(t) { tickets.set(t.code, clone(t)); return clone(t); },
    async updateTicket(code, patch) {
      const cur = tickets.get(code);
      if (!cur) return null;
      const next = { ...cur, ...patch };
      tickets.set(code, next);
      return clone(next);
    },
    async getUser(id) { return clone(users.get(id)); },
    async saveUser(u) { users.set(u.id, clone(u)); return clone(u); },
    async saveEvidence(e) { evidence.set(e.id, clone(e)); return clone(e); },
    async getEvidence(id) { return clone(evidence.get(id)); }
  };
}
module.exports = { createMemoryStore };
