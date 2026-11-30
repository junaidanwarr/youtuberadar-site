import type { Env } from './env';
import { ensureSchema } from './db';
import { randomToken, sha256 } from './crypto';
import { getCookie, isLocal } from './http';

export const SESSION_COOKIE = 'ur_session';
const SESSION_DAYS = 30;
export const LOGIN_TOKEN_MINUTES = 15;
/** Wrong codes allowed per sign-in request before it is burned. */
const MAX_CODE_ATTEMPTS = 5;

export interface User {
  id: string;
  email: string;
}

function cookie(request: Request, value: string, maxAge: number) {
  // Secure is dropped on http://localhost so local testing works.
  const secure = isLocal(request) && new URL(request.url).protocol === 'http:' ? '' : '; Secure';
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function getUser(request: Request, env: Env): Promise<User | null> {
  if (!env.DB) return null;
  const raw = getCookie(request, SESSION_COOKIE);
  if (!raw || !/^[0-9a-f]{64}$/.test(raw)) return null;
  await ensureSchema(env.DB);
  const row = await env.DB.prepare(
    `SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id_hash = ? AND s.expires_at > ?`,
  )
    .bind(await sha256(raw), Date.now())
    .first<User>();
  return row ?? null;
}

/** Six random digits, e.g. "048213". */
function sixDigits(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, '0');
}

/**
 * Creates a single-use sign-in request for an email: a link token and a
 * 6-digit code. Either one signs the person in, once. The code lets them
 * finish on the device they started on, even if the email opens elsewhere.
 */
export async function createLoginToken(db: D1Database, email: string): Promise<{ token: string; code: string }> {
  const token = randomToken();
  const code = sixDigits();
  const tokenHash = await sha256(token);
  await db.batch([
    // A new request replaces any older unused ones for the same email.
    db.prepare('UPDATE login_tokens SET used_at = ? WHERE email = ? AND used_at IS NULL').bind(Date.now(), email),
    db
      .prepare('INSERT INTO login_tokens (token_hash, email, expires_at, code_hash, attempts) VALUES (?, ?, ?, ?, 0)')
      .bind(tokenHash, email, Date.now() + LOGIN_TOKEN_MINUTES * 60_000, await sha256(`${tokenHash}:${code}`)),
  ]);
  return { token, code };
}

/**
 * Consumes a sign-in token. On success, finds or creates the account, links
 * any earlier purchases made with the same email, and returns a session cookie.
 */
export async function redeemLoginToken(db: D1Database, request: Request, token: string): Promise<{ user: User; setCookie: string } | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const hash = await sha256(token);
  const t = Date.now();
  // Mark used atomically so the token works exactly once.
  const claimed = await db
    .prepare('UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING email')
    .bind(t, hash, t)
    .first<{ email: string }>();
  if (!claimed) return null;

  return startSession(db, request, claimed.email);
}

/**
 * Signs in with the 6-digit code from the email. After MAX_CODE_ATTEMPTS wrong
 * tries the request is burned and a new code must be requested.
 */
export async function redeemLoginCode(
  db: D1Database,
  request: Request,
  email: string,
  code: string,
): Promise<{ user: User; setCookie: string } | 'invalid' | 'expired'> {
  const t = Date.now();
  const row = await db
    .prepare('SELECT token_hash, code_hash, attempts FROM login_tokens WHERE email = ? AND used_at IS NULL AND expires_at > ? ORDER BY expires_at DESC LIMIT 1')
    .bind(email, t)
    .first<{ token_hash: string; code_hash: string | null; attempts: number }>();
  if (!row || !row.code_hash || row.attempts >= MAX_CODE_ATTEMPTS) return 'expired';
  if (!/^\d{6}$/.test(code) || (await sha256(`${row.token_hash}:${code}`)) !== row.code_hash) {
    await db.prepare('UPDATE login_tokens SET attempts = attempts + 1 WHERE token_hash = ?').bind(row.token_hash).run();
    return row.attempts + 1 >= MAX_CODE_ATTEMPTS ? 'expired' : 'invalid';
  }
  const claimed = await db
    .prepare('UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL RETURNING email')
    .bind(t, row.token_hash)
    .first<{ email: string }>();
  if (!claimed) return 'expired';
  return startSession(db, request, claimed.email);
}

/** Finds or creates the account, links earlier payments by email, and opens a session. */
async function startSession(db: D1Database, request: Request, email: string): Promise<{ user: User; setCookie: string }> {
  const t = Date.now();
  let user = await db.prepare('SELECT id, email FROM users WHERE email = ?').bind(email).first<User>();
  if (!user) {
    user = { id: crypto.randomUUID(), email };
    await db.prepare('INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)').bind(user.id, email, t).run();
  }
  const sessionRaw = randomToken();
  await db.batch([
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(t, user.id),
    db.prepare('UPDATE purchases SET user_id = ? WHERE email = ? AND user_id IS NULL').bind(user.id, email),
    db
      .prepare('INSERT INTO sessions (id_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .bind(await sha256(sessionRaw), user.id, t, t + SESSION_DAYS * 86_400_000),
    db.prepare('DELETE FROM login_tokens WHERE expires_at < ?').bind(t - 86_400_000),
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t),
  ]);
  return { user, setCookie: cookie(request, sessionRaw, SESSION_DAYS * 86_400) };
}

export async function endSession(request: Request, env: Env): Promise<string> {
  const raw = getCookie(request, SESSION_COOKIE);
  if (raw && env.DB && /^[0-9a-f]{64}$/.test(raw)) {
    await ensureSchema(env.DB);
    await env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(await sha256(raw)).run();
  }
  return cookie(request, '', 0);
}
