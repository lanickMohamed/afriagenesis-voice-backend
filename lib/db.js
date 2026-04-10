/**
 * lib/db.js — AfrIAgenesis Voice Backend
 *
 * MVP: In-memory store (global Map).
 * - Local dev: persiste pendant toute la session Node.js ✅
 * - Vercel MVP: persiste par warm instance (suffit pour demo) ✅
 *
 * 🚀 Production: Remplace par Turso ou Upstash Redis.
 * Switching to Turso:
 *   npm install @libsql/client
 *   DATABASE_URL=libsql://your-db.turso.io
 *   DATABASE_AUTH_TOKEN=your_token
 *   → Décommente le bloc Turso ci-dessous et importe @libsql/client
 */

// ─── IN-MEMORY STORE ─────────────────────────────────────────────────────────
// Module-level singleton — partagé entre tous les appels dans le même process.
const memStore = new Map();

// ─── PUBLIC API ──────────────────────────────────────────────────────────────

/**
 * Crée une transaction.
 * @param {Object} data
 * @returns {Promise<Object>}
 */
export async function createTransaction(data) {
  memStore.set(data.transaction_id, { ...data });
  console.log(`[db] Created transaction: ${data.transaction_id} (total: ${memStore.size})`);
  return { ...data };
}

/**
 * Cherche une transaction par transaction_id OU reference.
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export async function getTransaction(id) {
  // Direct lookup by transaction_id
  if (memStore.has(id)) {
    return { ...memStore.get(id) };
  }

  // Search by reference
  for (const txn of memStore.values()) {
    if (txn.reference === id) {
      return { ...txn };
    }
  }

  return null;
}

/**
 * Met à jour le statut d'une transaction.
 * @param {string} transaction_id
 * @param {Object} updates
 * @returns {Promise<Object|null>}
 */
export async function updateTransaction(transaction_id, updates) {
  const txn = memStore.get(transaction_id);
  if (!txn) {
    console.warn(`[db] updateTransaction: not found — ${transaction_id}`);
    return null;
  }
  const updated = { ...txn, ...updates, updated_at: new Date().toISOString() };
  memStore.set(transaction_id, updated);
  return { ...updated };
}

/**
 * Liste toutes les transactions (debug/admin).
 * @returns {Promise<Array>}
 */
export async function getAllTransactions() {
  return Array.from(memStore.values()).sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at)
  );
}

/**
 * Vide le store (tests uniquement).
 */
export function _clearForTests() {
  memStore.clear();
}

// ─── TURSO ADAPTER (production — décommenter + npm install @libsql/client) ───
/*
import { createClient } from '@libsql/client';

const turso = createClient({
  url: process.env.DATABASE_URL,
  authToken: process.env.DATABASE_AUTH_TOKEN,
});

async function initSchema() {
  await turso.execute(`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      transaction_id TEXT UNIQUE NOT NULL,
      reference TEXT, country TEXT NOT NULL,
      method TEXT NOT NULL, amount REAL NOT NULL,
      currency TEXT NOT NULL, account TEXT,
      status TEXT DEFAULT 'pending',
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )
  `);
}

export async function createTransaction(data) {
  await initSchema();
  await turso.execute({
    sql: `INSERT INTO transactions VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    args: [data.id, data.transaction_id, data.reference, data.country,
           data.method, data.amount, data.currency, data.account,
           data.status, data.created_at, data.updated_at],
  });
  return data;
}
*/
