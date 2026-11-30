import type { Env } from './env';
import { HttpError } from './http';
import type { User } from './auth';
import { relayMembership } from './terms';

/**
 * Manual payments: bank transfer, Easypaisa and JazzCash.
 *
 * The member sends the money themselves, then submits the transaction ID on
 * /pay/. An admin checks it against the bank or wallet statement on /admin/
 * and approves it. Approval records a membership payment and lays its term:
 * the term starts at the moment of approval (never before the money was
 * actually confirmed) and runs for exactly `termMonths` calendar months.
 */

export type MethodId = 'bank' | 'easypaisa' | 'jazzcash';

export interface PayMethod {
  id: MethodId;
  name: string;
  /** Lines shown to the member, e.g. [['Account title', 'Ali Khan'], ['IBAN', 'PK..']]. */
  details: [label: string, value: string][];
}

const clean = (v?: string) => (v ?? '').trim();

/** Methods whose details are configured. Nothing is shown for a half-configured method. */
export function payMethods(env: Env): PayMethod[] {
  const out: PayMethod[] = [];
  const bankTitle = clean(env.PAY_BANK_TITLE);
  const bankAcct = clean(env.PAY_BANK_ACCOUNT);
  const iban = clean(env.PAY_BANK_IBAN);
  if (bankTitle && (bankAcct || iban)) {
    const d: PayMethod['details'] = [];
    if (clean(env.PAY_BANK_NAME)) d.push(['Bank', clean(env.PAY_BANK_NAME)]);
    d.push(['Account title', bankTitle]);
    if (bankAcct) d.push(['Account number', bankAcct]);
    if (iban) d.push(['IBAN', iban]);
    out.push({ id: 'bank', name: 'Bank transfer', details: d });
  }
  for (const [id, name, title, number] of [
    ['easypaisa', 'Easypaisa', env.PAY_EASYPAISA_TITLE, env.PAY_EASYPAISA_NUMBER],
    ['jazzcash', 'JazzCash', env.PAY_JAZZCASH_TITLE, env.PAY_JAZZCASH_NUMBER],
  ] as const) {
    if (clean(title) && clean(number)) out.push({ id, name, details: [['Account title', clean(title)], ['Mobile account', clean(number)]] });
  }
  return out;
}

export const METHOD_NAMES: Record<MethodId, string> = { bank: 'Bank transfer', easypaisa: 'Easypaisa', jazzcash: 'JazzCash' };

export function adminEmails(env: Env): string[] {
  return (env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function requireAdmin(env: Env, user: User | null): User {
  if (!user) throw new HttpError(401, 'sign_in_required');
  if (!adminEmails(env).includes(user.email)) throw new HttpError(403, 'not_admin');
  return user;
}

/** Transaction IDs are compared without spaces, dashes or case. */
export const normaliseRef = (ref: string) => ref.toUpperCase().replace(/[\s-]/g, '');

export interface ClaimRow {
  id: string;
  user_id: string;
  email: string;
  method: MethodId;
  reference: string;
  sender_name: string;
  sender_account: string;
  paid_on: string;
  amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'rejected' | 'refunded';
  /** 'membership' or 'template:<slug>'. */
  item: string;
  reason: string | null;
  sale_id: string | null;
  created_at: number;
  reviewed_at: number | null;
  reviewed_by: string | null;
}

/** 'template:case-file' -> 'case-file'; null for a membership payment. */
export const templateSlugOf = (item: string | null | undefined) => (item?.startsWith('template:') ? item.slice(9) : null);

/** Human name of what a claim pays for, e.g. "Case File template" or "Premium Membership". */
export function itemName(item: string | null | undefined, templates: { slug: string; name: string }[]): string {
  const slug = templateSlugOf(item);
  if (!slug) return 'Premium Membership';
  return `${templates.find((t) => t.slug === slug)?.name ?? slug} template`;
}

/**
 * Approves a pending claim. A membership payment is recorded at `now` and the
 * member's terms are re-laid; a single-template payment unlocks that template
 * for good from `now`. Idempotent on the claim's status.
 */
export async function approveClaim(db: D1Database, claim: ClaimRow, admin: string, months: number, now = Date.now()) {
  const saleId = `manual:${claim.id}`;
  const moved = await db
    .prepare(`UPDATE payment_claims SET status = 'approved', sale_id = ?, reviewed_at = ?, reviewed_by = ?, reason = NULL WHERE id = ? AND status = 'pending' RETURNING id`)
    .bind(saleId, now, admin, claim.id)
    .first();
  if (!moved) throw new HttpError(409, 'already_reviewed');
  const slug = templateSlugOf(claim.item);
  await db
    .prepare(
      `INSERT INTO purchases (sale_id, provider, email, user_id, offer_id, resource_slug, subscription_id, status, amount_cents, currency, paid_at, access_start, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, 'active', ?, ?, ?, ?, ?, ?)
       ON CONFLICT(sale_id) DO NOTHING`,
    )
    .bind(saleId, claim.method, claim.email, claim.user_id, slug ? 'single-template' : 'membership', slug, claim.amount, claim.currency, now, slug ? now : null, now, now)
    .run();
  if (!slug) await relayMembership(db, { userId: claim.user_id, email: claim.email }, months);
}

/** Marks an approved payment as refunded; its term is removed and later terms move forward. */
export async function refundClaim(db: D1Database, claim: ClaimRow, admin: string, reason: string, months: number, now = Date.now()) {
  if (claim.status !== 'approved' || !claim.sale_id) throw new HttpError(409, 'not_approved');
  await db.batch([
    db.prepare(`UPDATE payment_claims SET status = 'refunded', reason = ?, reviewed_at = ?, reviewed_by = ? WHERE id = ?`).bind(reason || null, now, admin, claim.id),
    db.prepare(`UPDATE purchases SET status = 'refunded', updated_at = ? WHERE sale_id = ?`).bind(now, claim.sale_id),
  ]);
  await relayMembership(db, { userId: claim.user_id, email: claim.email }, months);
}
