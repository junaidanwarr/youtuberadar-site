/**
 * Content model for Utube Radar.
 *
 * Data-integrity rule: every statement shown on a niche page carries an
 * evidence level. Nothing is rendered as fact unless it is `verified`
 * and has a source attached.
 */

/** How much weight a reader should put on a statement. */
export type Evidence =
  | 'verified' // checked against a cited source on the research date
  | 'estimate' // derived from data, method stated, not an exact figure
  | 'editorial' // our qualitative assessment; an opinion, not a measurement
  | 'pending'; // not researched yet; no claim is being made

export interface Source {
  label: string;
  url: string;
  /** ISO date the source was last checked. */
  checked?: string;
}

export interface Statement {
  text: string;
  evidence: Evidence;
  /** Index into the record's `sources` array, when evidence is verified/estimate. */
  source?: number;
}

export interface NicheSection {
  id:
    | 'market'
    | 'audience'
    | 'subniches'
    | 'ideas'
    | 'competition'
    | 'monetization'
    | 'formats';
  title: string;
  statements: Statement[];
}

export type RecordStatus = 'demo' | 'published';

/** A YouTube channel found by the Radar. Numbers are left out when the data has none. */
export interface RadarChannel {
  name: string;
  url: string;
  subs?: number;
  monthlyViews?: number;
  medianViews?: number;
  videos?: number;
  /** ISO date of the channel's oldest video. */
  oldestVideo?: string;
  topVideo?: string;
  /** ISO date the channel was found. */
  found?: string;
}

export interface Niche {
  slug: string;
  title: string;
  category: string; // Category.slug
  summary: string;
  intro: string;
  /** `demo` records illustrate the format only and contain no research data. */
  status: RecordStatus;
  /** ISO date; null until real research is recorded. */
  researchDate: string | null;
  sections: NicheSection[];
  sources: Source[];
  /** Template slugs. */
  relatedTemplates: string[];
  /** Breakout channels from the Radar, biggest first. Empty for research-only records. */
  channels: RadarChannel[];
  /** Position on the radar sort ("editor's order"); lower comes first. */
  order: number;
}

export interface Category {
  slug: string;
  name: string;
  description: string;
  /** Hue in degrees, used to tint the card's light. */
  hue: number;
  /** Glyph id rendered by CategoryGlyph. */
  glyph: string;
  /** Editorial caution shown on every niche in the category, if any. */
  sourcingNote?: string;
}

/** A worked example: a topic and the storyboard beats the template produced for it. */
export interface TemplateExample {
  topic: string;
  beats: string[];
}

/**
 * A Claude editing template: a video style packaged so Claude can turn the
 * member's own topic into a script, a storyboard and finished scenes in that
 * style. Not a project file for editing software.
 */
export interface Template {
  slug: string;
  name: string;
  /** One line that sums up the look, e.g. "Documents and dates that build a case". */
  tagline: string;
  description: string;
  categories: string[]; // Category.slug
  format: 'Long-form' | 'Shorts' | 'Both';
  /** Look label, e.g. "Investigative", "Archival". */
  style: string;
  /** The kind of video it suits best. */
  bestFor: string;
  /** free = any signed-in account can download it; premium = bought on its own, or included in Premium Membership. */
  access: 'free' | 'premium';
  /** Price in PKR to buy this one template for good. Premium templates only; missing = not sold on its own yet. */
  price?: number;
  /** Where it runs, e.g. ["Claude Code"]. */
  worksWith: string[];
  /** What the member needs, e.g. "A paid Claude plan". */
  needs: string[];
  /** What is in the download, e.g. "Claude skill (SKILL.md)". */
  includes: string[];
  /** Optional worked example shown publicly. */
  example?: TemplateExample;
  /** Optional preview clip made with the template: an https:// URL or a site path. */
  video?: string;
  status: RecordStatus;
  /** Real preview image: an https:// URL or a site path. Replaces the drawn illustration. */
  image?: string;
  /** Drawn illustration used when there is no image. */
  preview: 'timeline' | 'lowerthird' | 'map' | 'docu' | 'counter' | 'split' | 'caption' | 'chart' | 'title';
  hue: number;
  order: number;
}
