import type { Ctx } from '../../server/env';
import { handle, json, fail } from '../../server/http';
import { getUser } from '../../server/auth';
import { entitlements, loadCatalog, purchasesFor } from '../../server/catalog';

/**
 * GET /api/library — each unlocked item with the files available for it.
 * Files live in R2 under niches/<slug>/... and templates/<slug>/...
 */
export const onRequestGet = ({ env, request }: Ctx) =>
  handle(async () => {
    const user = await getUser(request, env);
    if (!user) return fail(401, 'sign_in_required');
    const [catalog, purchases] = await Promise.all([loadCatalog(env, request), purchasesFor(env.DB!, user.id, user.email)]);
    const items = entitlements(catalog, purchases);

    const withFiles = await Promise.all(
      items.map(async (item) => {
        if (!env.FILES) return { ...item, files: [] as { name: string; size: number }[] };
        const prefix = `${item.type === 'niche' ? 'niches' : 'templates'}/${item.slug}/`;
        const listed = await env.FILES.list({ prefix, limit: 100 });
        return {
          ...item,
          files: listed.objects
            .filter((o) => !o.key.endsWith('/'))
            .map((o) => ({ name: o.key.slice(prefix.length), size: o.size })),
        };
      }),
    );
    // Templates bought on their own that are still demonstration records: listed so the buyer
    // can see the purchase, but they have no files to download.
    const listed = new Set(items.map((i) => `${i.type}:${i.slug}`));
    const boughtDemos = purchases
      .filter((p) => p.offer_id === 'single-template' && p.status === 'active' && p.resource_slug && !listed.has(`template:${p.resource_slug}`))
      .map((p) => catalog.templates.find((t) => t.slug === p.resource_slug))
      .filter((t) => !!t)
      .map((t) => ({ type: 'template' as const, slug: t!.slug, title: t!.name, files: [] as { name: string; size: number }[], demo: true }));
    return json({ ok: true, storage: !!env.FILES, items: [...withFiles, ...boughtDemos] });
  });
