import type { Ctx } from '../../../server/env';
import { handle, fail } from '../../../server/http';
import { getUser } from '../../../server/auth';
import { ensureSchema } from '../../../server/db';
import { requireAdmin } from '../../../server/payments';

/** GET /api/admin/proof?id=<claim id> — the payment screenshot (admins only). */
export const onRequestGet = ({ env, request }: Ctx) =>
  handle(async () => {
    requireAdmin(env, await getUser(request, env));
    await ensureSchema(env.DB!);
    const id = new URL(request.url).searchParams.get('id') ?? '';
    const row = await env.DB!.prepare('SELECT mime, data FROM payment_proofs WHERE claim_id = ?').bind(id).first<{ mime: string; data: string }>();
    if (!row) return fail(404, 'not_found');
    const bin = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
    return new Response(bin, {
      headers: {
        'content-type': row.mime,
        'content-disposition': 'inline',
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      },
    });
  });
