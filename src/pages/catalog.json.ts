/**
 * Static catalogue the server functions read to decide what a payment
 * unlocks. Contains only public information (slugs, statuses, offer prices).
 */
import type { APIRoute } from 'astro';
import { niches } from '../data/niches';
import { templates } from '../data/templates';
import { offers } from '../data/offers';

export const GET: APIRoute = () =>
  new Response(
    JSON.stringify({
      niches: niches.map((n) => ({ slug: n.slug, title: n.title, status: n.status, relatedTemplates: n.relatedTemplates })),
      templates: templates.map((t) => ({ slug: t.slug, name: t.name, status: t.status, access: t.access, price: t.price ?? null })),
      offers: offers.map((o) => ({ id: o.id, name: o.name, termMonths: o.termMonths, price: o.price })),
    }),
    { headers: { 'content-type': 'application/json' } },
  );
