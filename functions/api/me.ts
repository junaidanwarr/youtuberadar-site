import type { Ctx } from '../../server/env';
import { handle, json } from '../../server/http';
import { getUser } from '../../server/auth';
import { entitlements, loadCatalog, purchasesFor } from '../../server/catalog';
import { membershipState } from '../../server/terms';
import { adminEmails, METHOD_NAMES, itemName, type ClaimRow } from '../../server/payments';

const iso = (ms: number | null) => (ms == null ? null : new Date(ms).toISOString());

/** GET /api/me — the signed-in user, their membership terms, submitted payments, and what is unlocked now. */
export const onRequestGet = ({ env, request }: Ctx) =>
  handle(async () => {
    const user = await getUser(request, env);
    if (!user) return json({ ok: true, user: null });
    const db = env.DB!;
    const [catalog, purchases, claimRows] = await Promise.all([
      loadCatalog(env, request),
      purchasesFor(db, user.id, user.email),
      db.prepare('SELECT * FROM payment_claims WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').bind(user.id).all<ClaimRow>(),
    ]);
    const now = Date.now();
    const isAdmin = adminEmails(env).includes(user.email);
    const pendingForAdmin = isAdmin
      ? ((await db.prepare(`SELECT COUNT(*) AS n FROM payment_claims WHERE status = 'pending'`).first<{ n: number }>())?.n ?? 0)
      : undefined;
    const terms = purchases.filter((p) => p.offer_id === 'membership');
    const state = membershipState(
      terms.map((p) => ({ start: p.access_start, end: p.access_end, status: p.status })),
      now,
    );
    return json({
      ok: true,
      user: { email: user.email },
      isAdmin,
      adminPending: pendingForAdmin,
      membership: {
        active: state.active,
        current: state.current && { start: iso(state.current.start), end: iso(state.current.end) },
        paidThrough: iso(state.paidThrough),
        queued: state.queued.map((q) => ({ start: iso(q.start), end: iso(q.end) })),
      },
      payments: terms.map((p) => ({
        paidAt: iso(p.paid_at ?? p.created_at),
        start: iso(p.access_start),
        end: iso(p.access_end),
        status: p.status === 'active' ? (p.access_end != null && p.access_end <= now ? 'expired' : p.access_start != null && p.access_start > now ? 'upcoming' : 'active') : p.status,
      })),
      claims: (claimRows.results ?? []).map((c) => ({
        item: c.item ?? 'membership',
        itemName: itemName(c.item, catalog.templates),
        method: METHOD_NAMES[c.method] ?? c.method,
        reference: c.reference,
        paidOn: c.paid_on,
        amount: c.amount,
        currency: c.currency,
        status: c.status,
        reason: c.reason,
        submittedAt: iso(c.created_at),
      })),
      library: entitlements(catalog, purchases, now),
      /** Templates bought on their own: kept for good. */
      owned: purchases.filter((p) => p.offer_id === 'single-template' && p.status === 'active' && p.resource_slug).map((p) => p.resource_slug),
    });
  });
