import type { Env } from './env';
import { HttpError } from './http';

/**
 * Where the paid files live.
 *
 * GitHub (used when DATA_REPO_TOKEN is set): the private data repo
 * (Moshsin1991/utube-radar), folder template-files/<slug>/ (niche files in
 * niche-files/<slug>/). Each download is fetched from GitHub at the moment a
 * buyer asks for it, using the read-only token, and passed straight through.
 * The repo stays private and nothing is copied anywhere.
 *
 * R2 (used when the FILES bucket is bound and there is no token): templates/<slug>/.
 *
 * Callers must check that the person owns the item first; this module only
 * fetches.
 */

export type FileKind = 'niche' | 'template';
export interface StoredFile {
  name: string;
  size: number;
}
export interface OpenedFile {
  body: ReadableStream;
  size?: number;
  contentType: string;
}

const DEFAULT_REPO = 'Moshsin1991/utube-radar';
const GH_API = 'https://api.github.com';

const useGitHub = (env: Env) => !!env.DATA_REPO_TOKEN;
export const filesConfigured = (env: Env) => useGitHub(env) || !!env.FILES;

const folderFor = (kind: FileKind) => (kind === 'niche' ? 'niche-files' : 'template-files');
const r2Prefix = (kind: FileKind, slug: string) => `${kind === 'niche' ? 'niches' : 'templates'}/${slug}/`;
/** Hidden files and README-style notes are never offered as downloads. */
const visible = (name: string) => !name.startsWith('.') && name !== '.gitkeep';

const TYPES: Record<string, string> = {
  zip: 'application/zip',
  pdf: 'application/pdf',
  md: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  json: 'application/json',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};
const typeOf = (name: string) => TYPES[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

function gh(env: Env, path: string, raw = false) {
  const repo = env.DATA_REPO || DEFAULT_REPO;
  const ref = env.DATA_BRANCH ? `?ref=${encodeURIComponent(env.DATA_BRANCH)}` : '';
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  return fetch(`${GH_API}/repos/${repo}/contents/${encoded}${ref}`, {
    headers: {
      authorization: `Bearer ${env.DATA_REPO_TOKEN}`,
      accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'utuberadar-site',
    },
  });
}

/** Files available for one niche or template. An item with no folder simply has none. */
export async function listFiles(env: Env, kind: FileKind, slug: string): Promise<StoredFile[]> {
  if (useGitHub(env)) {
    const res = await gh(env, `${folderFor(kind)}/${slug}`);
    if (res.status === 404) return [];
    if (!res.ok) throw new HttpError(502, res.status === 401 || res.status === 403 ? 'storage_auth_failed' : 'storage_unavailable');
    const items = (await res.json()) as { name: string; size: number; type: string }[];
    if (!Array.isArray(items)) return [];
    return items.filter((i) => i.type === 'file' && visible(i.name)).map((i) => ({ name: i.name, size: i.size }));
  }
  if (env.FILES) {
    const prefix = r2Prefix(kind, slug);
    const listed = await env.FILES.list({ prefix, limit: 100 });
    return listed.objects
      .map((o) => ({ name: o.key.slice(prefix.length), size: o.size }))
      .filter((f) => f.name && !f.name.includes('/') && visible(f.name));
  }
  return [];
}

/** Opens one file for download, or null when it does not exist. */
export async function openFile(env: Env, kind: FileKind, slug: string, name: string): Promise<OpenedFile | null> {
  if (useGitHub(env)) {
    const res = await gh(env, `${folderFor(kind)}/${slug}/${name}`, true);
    if (res.status === 404) return null;
    if (!res.ok || !res.body) throw new HttpError(502, res.status === 401 || res.status === 403 ? 'storage_auth_failed' : 'storage_unavailable');
    const len = Number(res.headers.get('content-length'));
    return { body: res.body, size: Number.isFinite(len) && len > 0 ? len : undefined, contentType: typeOf(name) };
  }
  if (env.FILES) {
    const obj = await env.FILES.get(`${r2Prefix(kind, slug)}${name}`);
    if (!obj) return null;
    return { body: obj.body, size: obj.size, contentType: obj.httpMetadata?.contentType || typeOf(name) };
  }
  return null;
}
