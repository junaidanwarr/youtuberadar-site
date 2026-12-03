import type { Ctx } from '../../server/env';
import { handle, json, fail } from '../../server/http';
import { getUser } from '../../server/auth';
import { entitlements, loadCatalog, purchasesFor } from '../../server/catalog';
import { filesConfigured, listFiles } from '../../server/files';

/**
 * GET /api/library — each unlocked item with the files available for it.
 * Files come from the private data repo (template-files/<slug>/), or R2.
 */
export const onRequestGet = ({ env, request }: Ctx) =>
  handle(async () => {
    const user = await getUser(request, env);
    if (!user) return fail(401, 'sign_in_required');
    const [catalog, purchases] = await Promise.all([loadCatalog(env, request), purchasesFor(env.DB!, user.id, user.email)]);
    const items = entitlements(catalog, purchases);

    const withFiles = await Promise.all(
      items.map(async (item) => {
        // One item's storage error must not hide the rest of the library.
        const files = await listFiles(env, item.type, item.slug).catch((e) => {
          console.error('listFiles', item.type, item.slug, e);
          return [] as { name: string; size: number }[];
        });
        return { ...item, files };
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
    return json({ ok: true, storage: filesConfigured(env), items: [...withFiles, ...boughtDemos] });
  });
