import type { Ctx } from '../../server/env';
import { json, isLocal } from '../../server/http';
import { emailConfigured } from '../../server/email';
import { loadCatalog } from '../../server/catalog';
import { payMethods } from '../../server/payments';
import { filesConfigured } from '../../server/files';

/** Which parts of the store are switched on. The UI reads this instead of guessing. */
export const onRequestGet = async ({ env, request }: Ctx) => {
  const catalog = await loadCatalog(env, request).catch(() => null);
  const payments = !!env.DB && payMethods(env).length > 0;
  return json({
    ok: true,
    accounts: !!env.DB && (emailConfigured(env) || (env.DEV_SHOW_LOGIN_LINK === '1' && isLocal(request))),
    payments,
    downloads: filesConfigured(env),
    newsletter: !!env.DB,
    offersOnSale: payments ? (catalog?.offers.filter((o) => o.price).map((o) => o.id) ?? []) : [],
  });
};
