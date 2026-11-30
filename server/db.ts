/**
 * D1 schema, created lazily on first use so a fresh database needs no manual
 * migration step. Every statement is idempotent.
 */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY,
     email TEXT NOT NULL UNIQUE,
     created_at INTEGER NOT NULL,
     last_login_at INTEGER
   )`,
  `CREATE TABLE IF NOT EXISTS login_tokens (
     token_hash TEXT PRIMARY KEY,
     email TEXT NOT NULL,
     expires_at INTEGER NOT NULL,
     used_at INTEGER
   )`,
  `CREATE TABLE IF NOT EXISTS sessions (
     id_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)`,
  // One row per confirmed payment. Access is derived from these rows on every
  // request, so a refund or an ended membership takes effect immediately.
  // status: active | refunded | disputed | ended
  `CREATE TABLE IF NOT EXISTS purchases (
     sale_id TEXT PRIMARY KEY,
     provider TEXT NOT NULL,
     email TEXT NOT NULL,
     user_id TEXT,
     offer_id TEXT NOT NULL,
     resource_slug TEXT,
     subscription_id TEXT,
     status TEXT NOT NULL,
     amount_cents INTEGER,
     currency TEXT,
     paid_at INTEGER,
     access_start INTEGER,
     access_end INTEGER,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS purchases_email ON purchases(email)`,
  `CREATE INDEX IF NOT EXISTS purchases_user ON purchases(user_id)`,
  `CREATE INDEX IF NOT EXISTS purchases_sub ON purchases(subscription_id)`,
  // Manual payments (bank, Easypaisa, JazzCash) submitted by members and
  // reviewed by an admin. status: pending | approved | rejected | refunded
  `CREATE TABLE IF NOT EXISTS payment_claims (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     email TEXT NOT NULL,
     method TEXT NOT NULL,
     reference TEXT NOT NULL,
     reference_norm TEXT NOT NULL,
     sender_name TEXT NOT NULL,
     sender_account TEXT NOT NULL,
     paid_on TEXT NOT NULL,
     amount INTEGER NOT NULL,
     currency TEXT NOT NULL,
     status TEXT NOT NULL,
     reason TEXT,
     sale_id TEXT,
     created_at INTEGER NOT NULL,
     reviewed_at INTEGER,
     reviewed_by TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS claims_user ON payment_claims(user_id)`,
  `CREATE INDEX IF NOT EXISTS claims_status ON payment_claims(status, created_at)`,
  // Payment screenshot attached to a claim, stored base64 (images are shrunk
  // in the browser first, so each stays well under D1's 2 MB value limit).
  `CREATE TABLE IF NOT EXISTS payment_proofs (
     claim_id TEXT PRIMARY KEY,
     mime TEXT NOT NULL,
     data TEXT NOT NULL,
     bytes INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  // The same transaction ID cannot be claimed twice (a rejected claim frees it).
  `CREATE UNIQUE INDEX IF NOT EXISTS claims_ref ON payment_claims(method, reference_norm) WHERE status <> 'rejected'`,
  // Which files were downloaded and when; the refund policy depends on it.
  `CREATE TABLE IF NOT EXISTS downloads (
     user_id TEXT NOT NULL,
     resource_type TEXT NOT NULL,
     resource_slug TEXT NOT NULL,
     file TEXT NOT NULL,
     at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS downloads_user ON downloads(user_id)`,
  `CREATE TABLE IF NOT EXISTS subscribers (
     email TEXT PRIMARY KEY,
     source TEXT,
     consent TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
     key TEXT PRIMARY KEY,
     count INTEGER NOT NULL,
     window_start INTEGER NOT NULL
   )`,
];

/** Columns added after the first release; added to older databases in place. */
const ADDED_COLUMNS: [table: string, column: string, type: string][] = [
  ['purchases', 'paid_at', 'INTEGER'],
  ['purchases', 'access_start', 'INTEGER'],
  ['purchases', 'access_end', 'INTEGER'],
  ['login_tokens', 'code_hash', 'TEXT'],
  ['login_tokens', 'attempts', 'INTEGER NOT NULL DEFAULT 0'],
  // What a payment is for: 'membership' or 'template:<slug>'.
  ['payment_claims', 'item', "TEXT NOT NULL DEFAULT 'membership'"],
];

async function migrate(db: D1Database) {
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
  for (const [table, column, type] of ADDED_COLUMNS) {
    const { results } = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
    if (!results?.some((c) => c.name === column)) await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run();
  }
}

let ready: Promise<void> | null = null;

export function ensureSchema(db: D1Database): Promise<void> {
  if (!ready) {
    ready = migrate(db)
      .then(() => undefined)
      .catch((e) => {
        ready = null;
        throw e;
      });
  }
  return ready;
}

/**
 * Fixed-window rate limit stored in D1. Returns false when the caller is over
 * the limit. Good enough for login and sign-up forms; not a DDoS shield.
 */
export async function allow(db: D1Database, key: string, limit: number, windowMs: number): Promise<boolean> {
  const t = Date.now();
  const row = await db.prepare('SELECT count, window_start FROM rate_limits WHERE key = ?').bind(key).first<{ count: number; window_start: number }>();
  if (!row || t - row.window_start > windowMs) {
    await db
      .prepare('INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start')
      .bind(key, t)
      .run();
    return true;
  }
  if (row.count >= limit) return false;
  await db.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return true;
}
