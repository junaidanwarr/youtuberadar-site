/**
 * Loads niche and template records pushed into /content by the data repo.
 *
 *   content/niches/<slug>.json
 *   content/templates/<slug>.json
 *
 * Every file is validated at build time. An invalid record FAILS THE BUILD
 * with a message naming the file and the field, so bad data can never reach
 * the live site. The rules here are the site's data-integrity promise in code:
 * a published niche needs a research date, and a statement marked verified or
 * estimate needs a source.
 *
 * The contract is documented in CONTENT-INTEGRATION.md.
 */
import { categories } from './categories';
import type { Evidence, Niche, NicheSection, Source, Statement, Template, TemplateExample, RadarChannel } from './types';

const EVIDENCE: Evidence[] = ['verified', 'estimate', 'editorial', 'pending'];
const SECTION_IDS: NicheSection['id'][] = [
  'market',
  'audience',
  'subniches',
  'ideas',
  'formats',
  'competition',
  'monetization',
];
const SECTION_TITLES: Record<NicheSection['id'], string> = {
  market: 'Market overview',
  audience: 'Audience characteristics',
  subniches: 'Sub-niche opportunities',
  ideas: 'Content ideas',
  formats: 'Content format recommendations',
  competition: 'Competition assessment',
  monetization: 'Monetization considerations',
};
const FORMATS = ['Long-form', 'Shorts', 'Both'];
const PREVIEWS = ['timeline', 'lowerthird', 'map', 'docu', 'counter', 'split', 'caption', 'chart', 'title'];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const categorySlugs = new Set(categories.map((c) => c.slug));

type Raw = Record<string, unknown>;

class Checker {
  constructor(private file: string) {}
  fail(msg: string): never {
    throw new Error(`[content] ${this.file}: ${msg}`);
  }
  str(o: Raw, key: string, { optional = false, max = 2000 } = {}): string {
    const v = o[key];
    if (v === undefined || v === null) {
      if (optional) return '';
      this.fail(`"${key}" is required`);
    }
    if (typeof v !== 'string' || !v.trim()) this.fail(`"${key}" must be a non-empty string`);
    if (v.length > max) this.fail(`"${key}" is longer than ${max} characters`);
    return v.trim();
  }
  list(o: Raw, key: string, { optional = false } = {}): string[] {
    const v = o[key];
    if (v === undefined && optional) return [];
    if (!Array.isArray(v) || v.some((x) => typeof x !== 'string' || !x.trim()))
      this.fail(`"${key}" must be an array of non-empty strings`);
    return (v as string[]).map((x) => x.trim());
  }
  oneOf<T extends string>(o: Raw, key: string, allowed: readonly T[]): T {
    const v = o[key];
    if (typeof v !== 'string' || !allowed.includes(v as T))
      this.fail(`"${key}" must be one of: ${allowed.join(', ')}`);
    return v as T;
  }
  date(o: Raw, key: string): string {
    const v = this.str(o, key);
    if (!ISO_DATE.test(v) || Number.isNaN(Date.parse(v))) this.fail(`"${key}" must be a date as YYYY-MM-DD`);
    if (Date.parse(v) > Date.now() + 86_400_000) this.fail(`"${key}" is in the future`);
    return v;
  }
  categories(values: string[], key: string) {
    for (const c of values)
      if (!categorySlugs.has(c)) this.fail(`"${key}" has unknown category "${c}". Known: ${[...categorySlugs].join(', ')}`);
  }
}

const slugFromPath = (path: string) => path.split('/').pop()!.replace(/\.json$/, '');

function parseNiche(path: string, raw: Raw, index: number): Niche {
  const c = new Checker(path);
  const slug = slugFromPath(path);
  if (!SLUG.test(slug)) c.fail('file name must be a lowercase-hyphen slug, e.g. sleep-science.json');
  if (raw.slug !== undefined && raw.slug !== slug) c.fail(`"slug" (${String(raw.slug)}) must match the file name (${slug})`);

  const status = c.oneOf(raw, 'status', ['demo', 'published'] as const);
  const category = c.str(raw, 'category');
  c.categories([category], 'category');

  const sources: Source[] = (Array.isArray(raw.sources) ? raw.sources : []).map((s: Raw, i: number) => {
    const sc = new Checker(`${path} sources[${i}]`);
    const url = sc.str(s, 'url');
    if (!/^https?:\/\//.test(url)) sc.fail('"url" must start with http:// or https://');
    return { label: sc.str(s, 'label', { max: 300 }), url, checked: s.checked ? sc.date(s, 'checked') : undefined };
  });

  if (!Array.isArray(raw.sections) || !raw.sections.length) c.fail('"sections" must be a non-empty array');
  const seen = new Set<string>();
  const sections: NicheSection[] = (raw.sections as Raw[]).map((sec, si) => {
    const sc = new Checker(`${path} sections[${si}]`);
    const id = sc.oneOf(sec, 'id', SECTION_IDS);
    if (seen.has(id)) sc.fail(`section "${id}" appears twice`);
    seen.add(id);
    if (!Array.isArray(sec.statements) || !sec.statements.length) sc.fail('"statements" must be a non-empty array');
    const statements: Statement[] = (sec.statements as Raw[]).map((st, i) => {
      const tc = new Checker(`${path} sections[${si}] (${id}) statements[${i}]`);
      const evidence = tc.oneOf(st, 'evidence', EVIDENCE);
      const text = tc.str(st, 'text', { max: 1200 });
      const needsSource = evidence === 'verified' || evidence === 'estimate';
      if (needsSource && st.source === undefined) tc.fail(`a "${evidence}" statement must cite a "source" (index into sources)`);
      if (st.source !== undefined) {
        if (!Number.isInteger(st.source) || (st.source as number) < 0 || (st.source as number) >= sources.length)
          tc.fail(`"source" ${String(st.source)} is not a valid index into sources (0-${sources.length - 1})`);
      }
      if (status === 'demo' && needsSource) tc.fail('demo records may only contain editorial or pending statements');
      return { text, evidence, source: st.source as number | undefined };
    });
    return { id, title: typeof sec.title === 'string' && sec.title.trim() ? sec.title.trim() : SECTION_TITLES[id], statements };
  });
  // Keep sections in the site's fixed reading order.
  sections.sort((a, b) => SECTION_IDS.indexOf(a.id) - SECTION_IDS.indexOf(b.id));

  let researchDate: string | null = null;
  if (status === 'published') {
    researchDate = c.date(raw, 'researchDate');
    if (!sources.length) c.fail('a published niche needs at least one entry in "sources"');
  } else if (raw.researchDate) {
    researchDate = c.date(raw, 'researchDate');
  }

  return {
    slug,
    title: c.str(raw, 'title', { max: 90 }),
    category,
    summary: c.str(raw, 'summary', { max: 220 }),
    intro: c.str(raw, 'intro'),
    status,
    researchDate,
    sections,
    sources,
    relatedTemplates: c.list(raw, 'relatedTemplates', { optional: true }),
    channels: parseChannels(path, raw.channels),
    order: typeof raw.order === 'number' ? raw.order : index,
  };
}

function parseChannels(path: string, raw: unknown): RadarChannel[] {
  if (raw === undefined || raw === null) return [];
  const c = new Checker(path);
  if (!Array.isArray(raw)) c.fail('"channels" must be an array');
  if ((raw as unknown[]).length > 3000) c.fail('"channels" has more than 3000 entries');
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
  return (raw as Raw[]).map((ch, i) => {
    const cc = new Checker(`${path} channels[${i}]`);
    const url = cc.str(ch, 'url', { max: 300 });
    if (!/^https:\/\/(www\.)?youtube\.com\//.test(url)) cc.fail('"url" must be a https://www.youtube.com/ link');
    return {
      name: cc.str(ch, 'name', { max: 120 }),
      url,
      subs: n(ch.subs),
      monthlyViews: n(ch.monthlyViews),
      medianViews: n(ch.medianViews),
      videos: n(ch.videos),
      oldestVideo: ch.oldestVideo ? cc.date(ch, 'oldestVideo') : undefined,
      topVideo: typeof ch.topVideo === 'string' ? ch.topVideo.slice(0, 200) : undefined,
      found: ch.found ? cc.date(ch, 'found') : undefined,
    };
  });
}

const MEDIA = /^(https:\/\/|\/)/;

function parseExample(path: string, raw: unknown): TemplateExample | undefined {
  if (raw === undefined || raw === null) return undefined;
  const c = new Checker(`${path} example`);
  if (typeof raw !== 'object' || Array.isArray(raw)) c.fail('must be an object with "topic" and "beats"');
  const e = raw as Raw;
  const beats = c.list(e, 'beats');
  if (beats.length < 2 || beats.length > 8) c.fail('"beats" must have 2 to 8 items');
  if (beats.some((x) => x.length > 140)) c.fail('each beat must be 140 characters or fewer');
  return { topic: c.str(e, 'topic', { max: 120 }), beats };
}

function parsePrice(c: Checker, raw: Raw): number | undefined {
  if (raw.price === undefined || raw.price === null) return undefined;
  if (typeof raw.price !== 'number' || !Number.isInteger(raw.price) || raw.price < 1 || raw.price > 1_000_000)
    c.fail('"price" must be a whole number of PKR, e.g. 1500');
  if (raw.access === 'free') c.fail('a free template cannot have a "price"');
  return raw.price as number;
}

function parseTemplate(path: string, raw: Raw, index: number): Template {
  const c = new Checker(path);
  const slug = slugFromPath(path);
  if (!SLUG.test(slug)) c.fail('file name must be a lowercase-hyphen slug, e.g. case-file-timeline.json');
  if (raw.slug !== undefined && raw.slug !== slug) c.fail(`"slug" (${String(raw.slug)}) must match the file name (${slug})`);

  const cats = c.list(raw, 'categories');
  if (!cats.length) c.fail('"categories" needs at least one category');
  c.categories(cats, 'categories');

  const image = c.str(raw, 'image', { optional: true, max: 500 });
  if (image && !/^(https:\/\/|\/)/.test(image)) c.fail('"image" must be an https:// URL or a site path starting with /');
  const hue = typeof raw.hue === 'number' ? raw.hue : (categories.find((x) => x.slug === cats[0])?.hue ?? 262);
  if (hue < 0 || hue > 360) c.fail('"hue" must be between 0 and 360');

  const video = c.str(raw, 'video', { optional: true, max: 500 });
  if (video && !MEDIA.test(video)) c.fail('"video" must be an https:// URL or a site path starting with /');
  const worksWith = c.list(raw, 'worksWith');
  if (!worksWith.length) c.fail('"worksWith" needs at least one entry, e.g. ["Claude Code"]');

  return {
    slug,
    name: c.str(raw, 'name', { max: 60 }),
    tagline: c.str(raw, 'tagline', { max: 90 }),
    description: c.str(raw, 'description', { max: 600 }),
    categories: cats,
    format: c.oneOf(raw, 'format', FORMATS) as Template['format'],
    style: c.str(raw, 'style', { max: 40 }),
    bestFor: c.str(raw, 'bestFor', { max: 80 }),
    access: c.oneOf(raw, 'access', ['free', 'premium'] as const),
    price: parsePrice(c, raw),
    worksWith,
    needs: c.list(raw, 'needs'),
    includes: c.list(raw, 'includes'),
    example: parseExample(path, raw.example),
    video: video || undefined,
    status: c.oneOf(raw, 'status', ['demo', 'published'] as const),
    preview: raw.preview === undefined ? 'title' : (c.oneOf(raw, 'preview', PREVIEWS) as Template['preview']),
    image: image || undefined,
    hue,
    order: typeof raw.order === 'number' ? raw.order : index,
  };
}

function load<T>(files: Record<string, unknown>, parse: (path: string, raw: Raw, i: number) => T): T[] {
  return Object.keys(files)
    .sort()
    .map((path, i) => {
      const mod = files[path] as { default?: unknown };
      const raw = (mod && typeof mod === 'object' && 'default' in mod ? mod.default : mod) as Raw;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`[content] ${path}: must contain one JSON object`);
      return parse(path, raw, i);
    });
}

export const pushedTemplates = load(import.meta.glob('/content/templates/*.json', { eager: true }), parseTemplate);
export const pushedNiches = load(import.meta.glob('/content/niches/*.json', { eager: true }), parseNiche);
