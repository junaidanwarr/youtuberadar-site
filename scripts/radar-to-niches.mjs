#!/usr/bin/env node
/**
 * Converts the YouTube Radar's data.json (Moshsin1991/utube-radar) into one
 * niche record per category in content/niches/.
 *
 *   node scripts/radar-to-niches.mjs <path/to/data.json> <content/niches dir>
 *
 * data.json shape: { metadata: { generated, ... }, niches: [ { category, channels: [...] } ] }
 * Each channel: name, url, subs, monthly_views, median_views, videos,
 * oldest_video_date, top_video, date_found, status, ...
 *
 * Only numbers present in the file are used; "N/A" and missing values are
 * left out, never estimated. The weekly workflow runs this before the build,
 * and the build then validates every record it writes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , dataPath, outDir] = process.argv;
if (!dataPath || !outDir) {
  console.error('usage: node scripts/radar-to-niches.mjs <data.json> <out dir>');
  process.exit(2);
}

const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
if (!data || !Array.isArray(data.niches)) throw new Error('data.json has no "niches" array');

// Category slugs the site knows, read from src/data/categories.ts so the two never drift apart.
const here = path.dirname(fileURLToPath(import.meta.url));
const catSrc = fs.readFileSync(path.join(here, '..', 'src', 'data', 'categories.ts'), 'utf8');
const known = new Map([...catSrc.matchAll(/slug:\s*'([^']+)',\s*name:\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));
const slugFor = (name) => {
  const s = String(name).trim().toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (known.has(s)) return s;
  if (known.has(`${s}s`)) return `${s}s`; // "Plant" -> "plants"
  return null;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const today = new Date().toISOString().slice(0, 10);
const generated = DAY.test(data.metadata?.generated ?? '') && data.metadata.generated <= today ? data.metadata.generated : today;

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
const day = (v) => (DAY.test(String(v ?? '')) && String(v) <= today ? String(v) : undefined);
const text = (v, max) => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return s && s.toUpperCase() !== 'N/A' ? s.slice(0, max) : undefined;
};
const median = (xs) => {
  const a = xs.filter((x) => x !== undefined).sort((p, q) => p - q);
  if (!a.length) return undefined;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
};
const short = (n) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n);
const monthsBetween = (from, to) => {
  const a = new Date(`${from}T00:00:00Z`), b = new Date(`${to}T00:00:00Z`);
  return Math.max(0, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) + (b.getUTCDate() >= a.getUTCDate() ? 0 : -1));
};

fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) if (f.endsWith('.json')) fs.unlinkSync(path.join(outDir, f));

const written = [];
for (const group of data.niches) {
  const category = slugFor(group?.category);
  if (!category) {
    console.warn(`::warning::Skipping category "${group?.category}": the site has no such category (add it to src/data/categories.ts).`);
    continue;
  }
  const catName = known.get(category);
  const seen = new Set();
  const channels = (Array.isArray(group.channels) ? group.channels : [])
    .filter((c) => c && (c.status === undefined || c.status === 'active'))
    .map((c) => ({
      name: text(c.name, 120),
      url: typeof c.url === 'string' && /^https:\/\/(www\.)?youtube\.com\//.test(c.url) ? c.url : undefined,
      subs: num(c.subs),
      monthlyViews: num(c.monthly_views),
      medianViews: num(c.median_views),
      videos: num(c.videos),
      oldestVideo: day(c.oldest_video_date),
      topVideo: text(c.top_video, 200),
      found: day(c.date_found),
    }))
    .filter((c) => c.name && c.url && !seen.has(c.url) && seen.add(c.url))
    .sort((a, b) => (b.monthlyViews ?? -1) - (a.monthlyViews ?? -1));
  if (!channels.length) continue;

  const n = channels.length;
  const slug = `${category}-breakout-channels`;
  const medMonthly = median(channels.map((c) => c.monthlyViews));
  const medSubs = median(channels.map((c) => c.subs));
  const medVideos = median(channels.map((c) => c.videos));
  const medAge = median(channels.map((c) => (c.oldestVideo ? monthsBetween(c.oldestVideo, generated) : undefined)));
  const plural = n === 1 ? 'channel' : 'channels';

  // Source 0 is the full table on the page itself; the rest are the top channels.
  const top = channels.slice(0, 5);
  const sources = [
    { label: `Utube Radar channel scan: ${n} ${catName} ${plural}, re-checked ${generated}. Every channel is listed with a link in the table on this page.`, url: `https://utuberadar.com/niches/${slug}/#channels`, checked: generated },
    ...top.map((c) => ({ label: `${c.name} on YouTube`, url: c.url, checked: c.found ?? generated })),
  ];

  const market = [];
  if (medMonthly !== undefined)
    market.push({ text: `The median channel here gets about ${short(medMonthly)} views a month (monthly views are approximate).`, evidence: 'estimate', source: 0 });
  if (top[0].monthlyViews !== undefined)
    market.push({ text: `The biggest, ${top[0].name}, gets about ${short(top[0].monthlyViews)} views a month.`, evidence: 'estimate', source: 1 });
  market.push({ text: `${n} new ${plural} in ${catName} reached this level within months of launching, which shows what viewers in this category are watching right now.`, evidence: 'editorial' });

  const competition = [];
  const typical = [medSubs !== undefined && `${short(medSubs)} subscribers`, medVideos !== undefined && `${medVideos} videos`, medAge !== undefined && `a first video about ${medAge} month${medAge === 1 ? '' : 's'} old`].filter(Boolean);
  if (typical.length) competition.push({ text: `A typical channel on this list has ${typical.join(', ')}.`, evidence: 'estimate', source: 0 });
  competition.push({ text: 'New channels are still breaking through in this category, so it is not closed to newcomers. That is not a guarantee that a new channel will grow.', evidence: 'editorial' });

  const ideas = top
    .map((c, i) => (c.topVideo ? { text: `“${c.topVideo}”: the most-viewed video on ${c.name}.`, evidence: 'verified', source: i + 1 } : null))
    .filter(Boolean);

  const sections = [{ id: 'market', title: 'Market overview', statements: market }, { id: 'competition', title: 'Competition assessment', statements: competition }];
  if (ideas.length) sections.push({ id: 'ideas', title: 'Breakout video examples', statements: ideas });

  const record = {
    title: `${catName}: Breakout Channels`,
    category,
    status: 'published',
    researchDate: generated,
    summary: `${n} new ${catName} ${plural}${medMonthly !== undefined ? ` pulling around ${short(medMonthly)} monthly views` : ''} within months of launch. Updated weekly.`.slice(0, 220),
    intro: `These ${catName} channels are only a few months old and already get large view counts. Each was found by the Utube Radar team and re-checked on ${generated}. Study what they make, then pick a Claude editing template to make your own version.`,
    sources,
    sections,
    channels,
    order: 0,
  };
  written.push([slug, record]);
}

written.sort((a, b) => b[1].channels.length - a[1].channels.length).forEach(([slug, rec], i) => {
  rec.order = i;
  fs.writeFileSync(path.join(outDir, `${slug}.json`), `${JSON.stringify(rec, null, 2)}\n`);
});
console.log(`Wrote ${written.length} niche records (${written.reduce((s, [, r]) => s + r.channels.length, 0)} channels) to ${outDir}`);
if (!written.length) {
  console.error('::error::data.json produced no niches.');
  process.exit(1);
}
