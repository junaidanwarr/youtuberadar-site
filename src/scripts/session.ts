/** Shared client helpers for the account and store APIs. */

export interface Status {
  accounts: boolean;
  payments: boolean;
  downloads: boolean;
  newsletter: boolean;
  offersOnSale: string[];
}
export interface LibraryItem {
  type: 'niche' | 'template';
  slug: string;
  title: string;
}
export interface Term {
  start: string;
  end: string;
}
export interface Claim {
  /** 'membership' or 'template:<slug>'. */
  item: string;
  itemName: string;
  method: string;
  reference: string;
  paidOn: string;
  amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'rejected' | 'refunded';
  reason: string | null;
  submittedAt: string;
}
export interface Me {
  user: { email: string } | null;
  membership?: { active: boolean; current: Term | null; paidThrough: string | null; queued: Term[] };
  isAdmin?: boolean;
  adminPending?: number;
  payments?: { paidAt: string; start: string | null; end: string | null; status: string }[];
  claims?: Claim[];
  library?: LibraryItem[];
  /** Slugs of templates bought on their own (kept for good). */
  owned?: string[];
}

/** "21 Nov 2026" in the visitor's own time zone. */
export const fmtDate = (isoDate: string | null) =>
  isoDate ? new Date(isoDate).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

const OFFLINE: Status = { accounts: false, payments: false, downloads: false, newsletter: false, offersOnSale: [] };

async function getJson<T>(url: string, fallback: T): Promise<T> {
  try {
    const r = await fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } });
    // A static host with no functions answers HTML; treat that as "not available".
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return fallback;
    return (await r.json()) as T;
  } catch {
    return fallback;
  }
}

let statusP: Promise<Status> | null = null;
let meP: Promise<Me> | null = null;
export const getStatus = () => (statusP ??= getJson<Status>('/api/status', OFFLINE));
export const getMe = () => (meP ??= getJson<Me>('/api/me', { user: null }));

export async function postJson<T = { ok: boolean; error?: string }>(url: string, body: unknown): Promise<T & { ok: boolean; error?: string }> {
  try {
    const r = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
    });
    if (!(r.headers.get('content-type') ?? '').includes('json')) return { ok: false, error: 'unavailable' } as never;
    return (await r.json()) as never;
  } catch {
    return { ok: false, error: 'network' } as never;
  }
}

export const MESSAGES: Record<string, string> = {
  invalid_email: 'That email address does not look right.',
  too_many_requests: 'Too many attempts. Please wait a while and try again.',
  email_not_configured: 'Sign-in is not switched on yet.',
  database_not_configured: 'Accounts are not switched on yet.',
  payments_not_configured: 'Payments are not open yet.',
  bad_method: 'Choose how you paid.',
  bad_reference: 'Enter the transaction ID exactly as it appears on your receipt (letters and numbers).',
  bad_sender_name: 'Enter the name on the account you paid from.',
  bad_sender_account: 'Enter the account or mobile number you paid from.',
  bad_paid_on: 'Enter the date you paid (within the last 60 days).',
  claim_pending: 'You already have a payment for this waiting to be confirmed. We will check it soon.',
  storage_auth_failed: 'Downloads are temporarily unavailable. Please try again later.',
  storage_unavailable: 'Downloads are temporarily unavailable. Please try again later.',
  file_not_found: 'That file is no longer available.',
  not_owned: 'You do not have access to this file.',
  already_owned: 'You already own this template. Download it from your account.',
  bad_item: 'That item cannot be bought.',
  not_on_sale: 'This is not on sale yet.',
  reference_used: 'This transaction ID has already been submitted.',
  not_admin: 'This account is not an admin.',
  proof_too_large: 'The screenshot is too large. Please attach a smaller image.',
  proof_not_image: 'The screenshot must be a JPG, PNG or WebP image.',
  proof_unreadable: 'That file could not be read as an image. Please attach a JPG or PNG screenshot.',
  already_reviewed: 'This payment was already reviewed.',
  reason_required: 'A reason is required.',
  not_approved: 'Only an approved payment can be refunded.',
  link_invalid_or_expired: 'This sign-in link has expired or was already used. Request a new one.',
  code_wrong: 'That code is not right. Check the email and try again.',
  code_expired: 'This code has expired or had too many tries. Request a new code.',
  consent_required: 'Please tick the box to confirm.',
  sign_in_required: 'Please sign in first.',
  unavailable: 'This feature is not available right now.',
  network: 'Could not reach the server. Check your connection and try again.',
};
export const message = (code?: string) => MESSAGES[code ?? ''] ?? 'Something went wrong. Please try again.';

/** Sends the visitor to the payment page, through sign-in first if needed. */
/** Sends the visitor to pay for `item` ('membership' or 'template:<slug>'), via sign-in if needed. */
export async function goToPayment(item = 'membership') {
  const me = await getMe();
  const pay = item === 'membership' ? '/pay/' : `/pay/?item=${encodeURIComponent(item)}`;
  location.href = me.user ? pay : `/account/?next=${encodeURIComponent(pay)}`;
}

/** True while the signed-in person has a running Premium Membership term. */
export const isPremium = (me: Me) => !!me.user && !!me.membership?.active;

/**
 * Buy prompts make no sense to someone who already has access. Any link marked
 * data-member-text (and optionally data-member-href) is rewritten for active
 * Premium Members, e.g. "Unlock all styles" -> "All styles unlocked".
 */
export async function syncMemberCtas() {
  const me = await getMe();
  if (!isPremium(me)) return;
  document.querySelectorAll<HTMLAnchorElement>('a[data-member-text]').forEach((a) => {
    a.textContent = a.dataset.memberText!;
    if (a.dataset.memberHref) a.href = a.dataset.memberHref;
    a.classList.add('is-member');
  });
}

/** Keeps the nav's account link in step with the session. */
export async function syncNav() {
  syncMemberCtas();
  const link = document.querySelector<HTMLAnchorElement>('[data-account-link]');
  if (!link) return;
  const [status, me] = await Promise.all([getStatus(), getMe()]);
  if (me.user) link.textContent = 'Account';
  else link.textContent = 'Sign in';
  link.hidden = !status.accounts && !me.user;
  const admin = document.querySelector<HTMLAnchorElement>('[data-admin-link]');
  if (admin && me.isAdmin) {
    admin.hidden = false;
    const n = me.adminPending ?? 0;
    admin.innerHTML = n ? `Payments <span class="nav__badge">${n}</span>` : 'Payments';
    admin.title = n ? `${n} payment${n === 1 ? '' : 's'} waiting for you` : 'No payments waiting';
  }
}
