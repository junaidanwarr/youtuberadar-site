import type { Ctx } from '../../../server/env';
import { handle, json, fail, readJson, requireSameOrigin, requireDb, normaliseEmail } from '../../../server/http';
import { ensureSchema, allow } from '../../../server/db';
import { redeemLoginCode } from '../../../server/auth';
import { sha256 } from '../../../server/crypto';

/** POST /api/auth/code { email, code } — sign in with the 6-digit code from the email. */
export const onRequestPost = ({ env, request }: Ctx) =>
  handle(async () => {
    requireSameOrigin(request);
    const db = requireDb(env);
    await ensureSchema(db);
    const body = await readJson<{ email?: unknown; code?: unknown }>(request);
    const email = normaliseEmail(body.email);
    const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
    const ip = request.headers.get('cf-connecting-ip') ?? 'local';
    if (!(await allow(db, `code:ip:${await sha256(ip)}`, 30, 3_600_000))) return fail(429, 'too_many_requests');
    const result = await redeemLoginCode(db, request, email, code);
    if (result === 'invalid') return fail(400, 'code_wrong');
    if (result === 'expired') return fail(400, 'code_expired');
    return json({ ok: true, user: { email: result.user.email } }, 200, { 'set-cookie': result.setCookie });
  });
