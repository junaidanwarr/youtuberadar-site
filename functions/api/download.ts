import type { Ctx } from '../../server/env';
import { handle, fail } from '../../server/http';
import { getUser } from '../../server/auth';
import { entitlements, loadCatalog, purchasesFor } from '../../server/catalog';
import { ensureSchema } from '../../server/db';
import { filesConfigured, openFile } from '../../server/files';

/**
 * GET /api/download?type=niche|template&slug=...&file=...
 * Streams one file (from the private data repo, or R2), but only to a
 * signed-in account that owns it. Access is re-checked on every download,
 * so a refund removes it at once.
 */
export const onRequestGet = ({ env, request }: Ctx) =>
  handle(async () => {
    const user = await getUser(request, env);
    if (!user) return fail(401, 'sign_in_required');
    if (!filesConfigured(env)) return fail(503, 'storage_not_configured');

    const q = new URL(request.url).searchParams;
    const type = q.get('type');
    const slug = q.get('slug') ?? '';
    const file = q.get('file') ?? '';
    if ((type !== 'niche' && type !== 'template') || !/^[a-z0-9-]+$/.test(slug)) return fail(400, 'bad_request');
    // No path tricks: a file name is a single path segment.
    if (!file || file.length > 200 || file.includes('/') || file.includes('\\') || file.startsWith('.') || file.includes('..'))
      return fail(400, 'bad_file');

    const [catalog, purchases] = await Promise.all([loadCatalog(env, request), purchasesFor(env.DB!, user.id, user.email)]);
    const owned = entitlements(catalog, purchases).some((r) => r.type === type && r.slug === slug);
    if (!owned) return fail(403, 'not_owned');

    const opened = await openFile(env, type, slug, file);
    if (!opened) return fail(404, 'file_not_found');

    await ensureSchema(env.DB!);
    await env.DB!.prepare('INSERT INTO downloads (user_id, resource_type, resource_slug, file, at) VALUES (?, ?, ?, ?, ?)')
      .bind(user.id, type, slug, file, Date.now())
      .run();

    const headers = new Headers({
      'content-type': opened.contentType,
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file)}`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    });
    if (opened.size) headers.set('content-length', String(opened.size));
    return new Response(opened.body, { headers });
  });
