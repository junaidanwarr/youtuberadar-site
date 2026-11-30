/**
 * Membership terms.
 *
 * A term starts at the payment time and ends exactly `months` calendar months
 * later, at the same time of day (UTC). When the target month is shorter, the
 * end clamps to its last day: 31 Oct + 4 months = 28 Feb (29 Feb in leap years).
 *
 * Paying again while a term is still running queues the new term to start the
 * instant the current one ends. Paying after it has ended starts a fresh term
 * at the new payment time. A refunded or disputed payment is removed and the
 * remaining terms are re-laid in payment order, so nobody keeps unpaid days.
 */

export function addMonthsUTC(ms: number, months: number): number {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(d.getUTCDate(), lastDay), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
}

export interface TermPayment {
  sale_id: string;
  paid_at: number;
  status: string;
}

export interface Term {
  sale_id: string;
  start: number;
  end: number;
}

/** Lays paid terms end to end in payment order. Only `active` payments count. */
export function layTerms(payments: TermPayment[], months: number): Term[] {
  const out: Term[] = [];
  let cursor = 0;
  for (const p of [...payments].sort((a, b) => a.paid_at - b.paid_at || a.sale_id.localeCompare(b.sale_id))) {
    if (p.status !== 'active') continue;
    const start = Math.max(p.paid_at, cursor);
    const end = addMonthsUTC(start, months);
    out.push({ sale_id: p.sale_id, start, end });
    cursor = end;
  }
  return out;
}

/**
 * Recomputes and stores access_start / access_end for every membership
 * payment belonging to the same buyer (matched by account or email).
 */
export async function relayMembership(db: D1Database, who: { userId: string | null; email: string }, months: number) {
  const { results } = await db
    .prepare(
      `SELECT sale_id, paid_at, status FROM purchases
       WHERE offer_id = 'membership' AND (email = ? OR (? IS NOT NULL AND user_id = ?))`,
    )
    .bind(who.email, who.userId, who.userId)
    .all<TermPayment>();
  const rows = results ?? [];
  const terms = new Map(layTerms(rows, months).map((t) => [t.sale_id, t]));
  const t = Date.now();
  await db.batch(
    rows.map((r) => {
      const term = terms.get(r.sale_id);
      return db
        .prepare('UPDATE purchases SET access_start = ?, access_end = ?, updated_at = ? WHERE sale_id = ?')
        .bind(term?.start ?? null, term?.end ?? null, t, r.sale_id);
    }),
  );
}

export interface MembershipState {
  active: boolean;
  /** Current term, or the next one if a renewal is queued and none is running. */
  current: { start: number; end: number } | null;
  /** Date the paid-up period finally ends, counting queued renewals. */
  paidThrough: number | null;
  /** Terms that start after the current one ends. */
  queued: { start: number; end: number }[];
}

export function membershipState(terms: { start: number | null; end: number | null; status: string }[], now = Date.now()): MembershipState {
  const valid = terms
    .filter((t) => t.status === 'active' && t.start != null && t.end != null)
    .map((t) => ({ start: t.start!, end: t.end! }))
    .sort((a, b) => a.start - b.start);
  const current = valid.find((t) => t.start <= now && now < t.end) ?? null;
  const future = valid.filter((t) => t.start > now);
  const paidThrough = valid.length && valid[valid.length - 1].end > now ? valid[valid.length - 1].end : null;
  return { active: !!current, current: current ?? future[0] ?? null, paidThrough, queued: current ? future : future.slice(1) };
}
