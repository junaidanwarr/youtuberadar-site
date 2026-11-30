/**
 * ACCESS OFFER — the single source of truth for what can be bought.
 *
 * How the site works: niche research is free to read. Templates are what is
 * sold, in two ways:
 *   1. One template on its own, at its own `price` (src/data/templates.ts).
 *      Bought once, it stays in the buyer's library for good.
 *   2. Premium Membership (below): every premium template for one term.
 *      People who pay for it are called Premium Members everywhere on the site.
 *   - One term lasts `termMonths` calendar months (4 = three terms a year).
 *   - Members pay by bank transfer, Easypaisa or JazzCash and submit the
 *     transaction ID. The term starts when the payment is confirmed and ends
 *     exactly `termMonths` later.
 *   - It does not renew by itself. Paying again adds a new term; if the current
 *     term is still running, the new one starts the moment it ends, so no paid
 *     days are lost.
 *
 * The receiving account details are NOT kept here (this file is public in git);
 * they are set as PAY_* variables in the Cloudflare Pages project and shown only
 * to signed-in members. See STORE-SETUP.md.
 */
export type OfferKind = 'membership';

export interface Offer {
  id: OfferKind;
  name: string;
  blurb: string;
  includes: string[];
  /** Length of one paid term, in calendar months. */
  termMonths: number;
  /** Price per term. null = not decided. */
  price: { amount: number; currency: string } | null;
}

export const membership: Offer = {
  id: 'membership',
  name: 'Premium Membership',
  blurb: 'Every premium Claude editing template for one 4-month term. Best value if you want more than a few styles.',
  includes: [
    'Every premium Claude editing template',
    'New templates published during your term',
    'Downloads from your account while your term is active',
  ],
  termMonths: 4,
  price: { amount: 6500, currency: 'PKR' },
};

export const offers: Offer[] = [membership];

export const offerById = (id: string) => offers.find((o) => o.id === id);

/** Payment methods offered. Which ones are live depends on the PAY_* settings. */
export const paymentMethodNames = ['Bank transfer', 'Easypaisa', 'JazzCash'];

/** 1500 -> "PKR 1,500" */
export function formatPkr(amount: number, currency = 'PKR'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code', maximumFractionDigits: 0 })
    .format(amount)
    .replace(/ /g, ' ');
}

/** "PKR 6,500" */
export function formatAmount(o: Offer): string | null {
  return o.price ? formatPkr(o.price.amount, o.price.currency) : null;
}

/** "PKR 6,500 / 4 months" */
export function formatPrice(o: Offer): string | null {
  const amount = formatAmount(o);
  return amount ? `${amount} / ${o.termMonths} months` : null;
}
