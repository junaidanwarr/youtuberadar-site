import type { Ctx } from '../../../server/env';
import { handle, json, fail } from '../../../server/http';
import { getUser } from '../../../server/auth';
import { loadCatalog } from '../../../server/catalog';
import { payMethods } from '../../../server/payments';

/**
 * GET /api/pay/methods — where to send the money. Signed-in members only, so
 * account numbers are not published on the open web or in search results.
 */
export const onRequestGet = ({ env, request }: Ctx) =>
  handle(async () => {
    const user = await getUser(request, env);
    if (!user) return fail(401, 'sign_in_required');
    const catalog = await loadCatalog(env, request);
    const offer = catalog.offers.find((o) => o.id === 'membership');
    const methods = payMethods(env);
    if (!offer?.price || !methods.length) return fail(503, 'payments_not_configured');
    return json({ ok: true, price: offer.price, termMonths: offer.termMonths, methods });
  });
