import type { Env } from './env';

export interface Catalog {
  niches: { slug: string; title: string; status: 'demo' | 'published'; relatedTemplates: string[] }[];
  templates: { slug: string; name: string; status: 'demo' | 'published'; access?: 'free' | 'premium'; price?: number | null }[];
  offers: { id: string; name: string; termMonths: number; price: { amount: number; currency: string } | null }[];
}

export type ResourceType = 'niche' | 'template';
export interface Resource {
  type: ResourceType;
  slug: string;
  title: string;
}

/** Reads /catalog.json from the built site, which src/pages/catalog.json.ts generates. */
export async function loadCatalog(env: Env, request: Request): Promise<Catalog> {
  const res = await env.ASSETS.fetch(new URL('/catalog.json', request.url));
  if (!res.ok) throw new Error('catalog_missing');
  return res.json();
}

export interface PurchaseRow {
  sale_id: string;
  offer_id: string;
  resource_slug: string | null;
  status: string;
  created_at: number;
  paid_at: number | null;
  access_start: number | null;
  access_end: number | null;
}

/**
 * Works out exactly which resources a set of purchases unlocks right now.
 * Niche research and free templates are unlocked for every signed-in account.
 * A single-template purchase unlocks that template for good. A membership
 * payment unlocks every template only inside its term (access_start <= now <
 * access_end). Only published records are ever unlocked.
 */
export function entitlements(catalog: Catalog, purchases: PurchaseRow[], now = Date.now()): Resource[] {
  const out = new Map<string, Resource>();
  const pubN = new Map(catalog.niches.filter((n) => n.status === 'published').map((n) => [n.slug, n]));
  const pubT = new Map(catalog.templates.filter((t) => t.status === 'published').map((t) => [t.slug, t]));
  const addN = (slug: string) => {
    const n = pubN.get(slug);
    if (n) out.set(`niche:${slug}`, { type: 'niche', slug, title: n.title });
  };
  const addT = (slug: string) => {
    const t = pubT.get(slug);
    if (t) out.set(`template:${slug}`, { type: 'template', slug, title: t.name });
  };

  // Free for every signed-in account: all niche research, and free templates.
  pubN.forEach((_, s) => addN(s));
  for (const t of catalog.templates) if (t.access === 'free') addT(t.slug);

  for (const p of purchases) {
    if (p.status !== 'active') continue;
    switch (p.offer_id) {
      case 'membership':
        if (p.access_start == null || p.access_end == null || now < p.access_start || now >= p.access_end) break;
        pubT.forEach((_, s) => addT(s));
        break;
      case 'bundle': {
        if (!p.resource_slug) break;
        addN(p.resource_slug);
        pubN.get(p.resource_slug)?.relatedTemplates.forEach(addT);
        break;
      }
      case 'single-niche':
        if (p.resource_slug) addN(p.resource_slug);
        break;
      case 'single-template':
        if (p.resource_slug) addT(p.resource_slug);
        break;
    }
  }
  return [...out.values()];
}

export async function purchasesFor(db: D1Database, userId: string, email: string): Promise<PurchaseRow[]> {
  const { results } = await db
    .prepare('SELECT sale_id, offer_id, resource_slug, status, created_at, paid_at, access_start, access_end FROM purchases WHERE user_id = ? OR email = ? ORDER BY COALESCE(paid_at, created_at) DESC')
    .bind(userId, email)
    .all<PurchaseRow>();
  return results ?? [];
}
