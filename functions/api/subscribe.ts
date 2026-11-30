import type { Ctx } from '../../server/env';
import { handle, json, fail, readJson, requireSameOrigin, normaliseEmail, requireDb } from '../../server/http';
import { ensureSchema, allow } from '../../server/db';
import { sha256 } from '../../server/crypto';

/** Exact wording the visitor agreed to, stored with each sign-up as the consent record. */
export const CONSENT_TEXT = 'Email me when new niches and templates are published. I can unsubscribe at any time.';

/**
 * POST /api/subscribe { email, consent: true, source?, website? }
 * "website" is a honeypot field: real visitors never fill it in.
 */
export const onRequestPost = ({ env, request }: Ctx) =>
  handle(async () => {
    requireSameOrigin(request);
    const db = requireDb(env);
    const body = await readJson<{ email?: unknown; consent?: unknown; source?: unknown; website?: unknown }>(request);
    if (typeof body.website === 'string' && body.website.trim()) return json({ ok: true }); // bot: pretend success
    if (body.consent !== true) return fail(400, 'consent_required');
    const email = normaliseEmail(body.email);
    const source = typeof body.source === 'string' ? body.source.slice(0, 40) : null;

    await ensureSchema(db);
    const ip = request.headers.get('cf-connecting-ip') ?? 'local';
    if (!(await allow(db, `sub:ip:${await sha256(ip)}`, 10, 3_600_000))) return fail(429, 'too_many_requests');

    await db
      .prepare('INSERT INTO subscribers (email, source, consent, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING')
      .bind(email, source, CONSENT_TEXT, Date.now())
      .run();
    return json({ ok: true });
  });
