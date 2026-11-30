import type { Ctx } from '../../../server/env';
import { handle, json, fail, readJson, requireSameOrigin, requireDb } from '../../../server/http';
import { ensureSchema } from '../../../server/db';
import { redeemLoginToken } from '../../../server/auth';

/**
 * POST /api/auth/verify { token }
 * A POST from the verify page rather than a GET on the emailed link, so mail
 * scanners that pre-open links cannot use up the token.
 */
export const onRequestPost = ({ env, request }: Ctx) =>
  handle(async () => {
    requireSameOrigin(request);
    const db = requireDb(env);
    await ensureSchema(db);
    const { token } = await readJson<{ token?: unknown }>(request);
    const result = await redeemLoginToken(db, request, typeof token === 'string' ? token : '');
    if (!result) return fail(400, 'link_invalid_or_expired');
    return json({ ok: true, user: { email: result.user.email } }, 200, { 'set-cookie': result.setCookie });
  });
