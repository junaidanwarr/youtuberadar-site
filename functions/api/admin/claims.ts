import type { Ctx } from '../../../server/env';
import { handle, json, fail, readJson, requireSameOrigin, siteUrl } from '../../../server/http';
import { getUser } from '../../../server/auth';
import { ensureSchema } from '../../../server/db';
import { loadCatalog } from '../../../server/catalog';
import { requireAdmin, approveClaim, refundClaim, METHOD_NAMES, itemName, templateSlugOf, type ClaimRow } from '../../../server/payments';
import { membershipState } from '../../../server/terms';
import { sendNotice } from '../../../server/email';

const iso = (ms: number | null) => (ms == null ? null : new Date(ms).toISOString());

const TABS = ['pending', 'approved', 'rejected', 'refunded', 'all'] as const;

/** GET /api/admin/claims?status=pending|approved|rejected|refunded|all&q=email-or-TID (admins only). */
export const onRequestGet = ({ env, request }: Ctx) =>
  handle(async () => {
    requireAdmin(env, await getUser(request, env));
    const db = env.DB!;
    await ensureSchema(db);
    const catalog = await loadCatalog(env, request);
    const params = new URL(request.url).searchParams;
    const tab = (TABS as readonly string[]).includes(params.get('status') ?? '') ? params.get('status')! : 'pending';
    const q = (params.get('q') ?? '').trim().toLowerCase().slice(0, 80);
    const where: string[] = [];
    const binds: unknown[] = [];
    if (tab !== 'all') {
      where.push('c.status = ?');
      binds.push(tab);
    }
    if (q) {
      where.push('(c.email LIKE ? OR LOWER(c.reference) LIKE ? OR c.reference_norm LIKE ?)');
      binds.push(`%${q}%`, `%${q}%`, `%${q.toUpperCase().replace(/[\s-]/g, '')}%`);
    }
    const { results } = await db
      .prepare(
        `SELECT c.*, (p.claim_id IS NOT NULL) AS has_proof FROM payment_claims c LEFT JOIN payment_proofs p ON p.claim_id = c.id
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY c.created_at ${tab === 'pending' ? 'ASC' : 'DESC'} LIMIT 200`,
      )
      .bind(...binds)
      .all<ClaimRow & { has_proof: number }>();
    const { results: countRows } = await db
      .prepare('SELECT status, COUNT(*) AS n FROM payment_claims GROUP BY status')
      .all<{ status: string; n: number }>();
    const counts = Object.fromEntries((countRows ?? []).map((r) => [r.status, r.n]));
    const claims = results ?? [];

    // Each member's paid-up date, so the admin can see what an approval adds to.
    const paidThrough = new Map<string, number | null>();
    for (const email of new Set(claims.map((c) => c.email))) {
      const { results: rows } = await db
        .prepare(`SELECT access_start AS start, access_end AS end, status FROM purchases WHERE offer_id = 'membership' AND email = ?`)
        .bind(email)
        .all<{ start: number | null; end: number | null; status: string }>();
      paidThrough.set(email, membershipState(rows ?? []).paidThrough);
    }
    return json({
      ok: true,
      counts,
      claims: claims.map((c) => ({
        id: c.id,
        email: c.email,
        item: c.item ?? 'membership',
        itemName: itemName(c.item, catalog.templates),
        method: METHOD_NAMES[c.method] ?? c.method,
        reference: c.reference,
        senderName: c.sender_name,
        senderAccount: c.sender_account,
        paidOn: c.paid_on,
        amount: c.amount,
        currency: c.currency,
        status: c.status,
        reason: c.reason,
        submittedAt: iso(c.created_at),
        reviewedAt: iso(c.reviewed_at),
        reviewedBy: c.reviewed_by,
        memberPaidThrough: iso(paidThrough.get(c.email) ?? null),
        hasProof: !!c.has_proof,
      })),
    });
  });

/** POST /api/admin/claims { id, action: approve | reject | refund, reason? } */
export const onRequestPost = ({ env, request }: Ctx) =>
  handle(async () => {
    requireSameOrigin(request);
    const admin = requireAdmin(env, await getUser(request, env));
    const db = env.DB!;
    await ensureSchema(db);
    const body = await readJson<{ id?: unknown; action?: unknown; reason?: unknown }>(request);
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';
    const claim = typeof body.id === 'string' ? await db.prepare('SELECT * FROM payment_claims WHERE id = ?').bind(body.id).first<ClaimRow>() : null;
    if (!claim) return fail(404, 'not_found');
    const catalog = await loadCatalog(env, request);
    const months = catalog.offers.find((o) => o.id === 'membership')?.termMonths ?? 4;
    const account = `${siteUrl(env, request)}/account/`;

    let term: { start: number; end: number } | null = null;
    switch (body.action) {
      case 'approve':
        if (claim.status !== 'pending') return fail(409, 'already_reviewed');
        await approveClaim(db, claim, admin.email, months);
        term = await db
          .prepare('SELECT access_start AS start, access_end AS end FROM purchases WHERE sale_id = ?')
          .bind(`manual:${claim.id}`)
          .first<{ start: number; end: number }>();
        if (templateSlugOf(claim.item))
          await sendNotice(env, [claim.email], `Your ${itemName(claim.item, catalog.templates)} is ready`, [
            `We have confirmed your ${METHOD_NAMES[claim.method]} payment (transaction ${claim.reference}).`,
            `The ${itemName(claim.item, catalog.templates)} is now yours to keep. Download it from your account: ${account}`,
          ]);
        else
          await sendNotice(env, [claim.email], 'You are now a Utube Radar Premium Member', [
            `We have confirmed your ${METHOD_NAMES[claim.method]} payment (transaction ${claim.reference}).`,
            `Your Premium Membership term dates are on your account page: ${account}`,
          ]);
        break;
      case 'reject':
        if (claim.status !== 'pending') return fail(409, 'already_reviewed');
        if (!reason) return fail(400, 'reason_required');
        await db
          .prepare(`UPDATE payment_claims SET status = 'rejected', reason = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ? AND status = 'pending'`)
          .bind(reason, Date.now(), admin.email, claim.id)
          .run();
        await sendNotice(env, [claim.email], 'We could not confirm your Utube Radar payment', [
          `We could not match transaction ${claim.reference} to a payment we received.`,
          `Reason: ${reason}`,
          `You can check the details and submit it again from your account: ${account}`,
        ]);
        break;
      case 'refund':
        await refundClaim(db, claim, admin.email, reason, months);
        break;
      default:
        return fail(400, 'bad_action');
    }
    return json({ ok: true, term: term && { start: iso(term.start), end: iso(term.end) } });
  });
