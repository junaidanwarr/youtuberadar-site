import type { Env } from './env';

export function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

export const fail = (status: number, error: string) => json({ ok: false, error }, status);

/** Thrown inside handlers to short-circuit with a JSON error. */
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.code);
    console.error(e);
    return fail(500, 'server_error');
  }
}

/**
 * Same-origin guard for state-changing requests that rely on the session cookie.
 * Browsers always send Origin on cross-site POSTs, so a mismatch is rejected.
 */
export function requireSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return;
  if (origin !== new URL(request.url).origin) throw new HttpError(403, 'bad_origin');
}

export async function readJson<T = Record<string, unknown>>(request: Request, maxBytes = 8_000): Promise<T> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) throw new HttpError(415, 'expected_json');
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, 'too_large');
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, 'bad_json');
  }
}

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;

export function normaliseEmail(input: unknown): string {
  if (typeof input !== 'string') throw new HttpError(400, 'invalid_email');
  const email = input.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) throw new HttpError(400, 'invalid_email');
  return email;
}

export function isLocal(request: Request) {
  const h = new URL(request.url).hostname;
  return h === 'localhost' || h === '127.0.0.1';
}

export function siteUrl(env: Env, request: Request): string {
  if (isLocal(request)) return new URL(request.url).origin;
  return (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '');
}

export function requireDb(env: Env): D1Database {
  if (!env.DB) throw new HttpError(503, 'database_not_configured');
  return env.DB;
}
