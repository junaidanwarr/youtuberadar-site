import type { Ctx } from '../../../server/env';
import { handle, json, fail, readJson, requireSameOrigin, normaliseEmail, requireDb, siteUrl, isLocal } from '../../../server/http';
import { ensureSchema, allow } from '../../../server/db';
import { createLoginToken } from '../../../server/auth';
import { emailConfigured, sendLoginEmail } from '../../../server/email';
import { sha256 } from '../../../server/crypto';

/**
 * POST /api/auth/request { email, next? }
 * Emails a one-time sign-in link and a 6-digit code. Always answers the same way whether or not
 * the email has an account, so the form cannot be used to probe for users.
 */
export const onRequestPost = ({ env, request }: Ctx) =>
  handle(async () => {
    requireSameOrigin(request);
    const db = requireDb(env);
    const devLink = env.DEV_SHOW_LOGIN_LINK === '1' && isLocal(request);
    if (!emailConfigured(env) && !devLink) return fail(503, 'email_not_configured');

    const body = await readJson<{ email?: unknown; next?: unknown }>(request);
    const email = normaliseEmail(body.email);
    const next = typeof body.next === 'string' && /^\/(?!\/)[a-z0-9/_?=:.%-]*$/i.test(body.next) ? body.next : '/account/';
    await ensureSchema(db);

    const ip = request.headers.get('cf-connecting-ip') ?? 'local';
    if (!(await allow(db, `login:ip:${await sha256(ip)}`, 20, 3_600_000)) || !(await allow(db, `login:email:${email}`, 5, 3_600_000))) {
      return fail(429, 'too_many_requests');
    }

    const { token, code } = await createLoginToken(db, email);
    const link = `${siteUrl(env, request)}/account/verify/?token=${token}&next=${encodeURIComponent(next)}`;
    if (devLink) return json({ ok: true, devLink: link, devCode: code });
    await sendLoginEmail(env, email, link, code);
    return json({ ok: true });
  });
