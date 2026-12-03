import type { Template } from './types';
import { pushedTemplates } from './load';

/**
 * CLAUDE EDITING TEMPLATES
 *
 * A template is a video style packaged for Claude: a skill, a scene library,
 * reference frames and a walkthrough. The member brings a topic; Claude writes
 * the script, storyboards it and builds the scenes in that style.
 *
 * PRICES: every template is paid. Each has its own `price` in PKR; the owner
 * set PKR 1,500 for all of them on 2026-11-30.
 *
 * All records below are DEMONSTRATION records describing the planned range.
 * Requirements, contents and example storyboards are indicative, and previews
 * are drawn illustrations, until a real template is published by the data repo.
 */
const t = (x: Omit<Template, 'status' | 'order'>, i: number): Template => ({ ...x, status: 'demo', order: i });

const CODE = ['Claude Code'];
const NEEDS = ['A paid Claude plan that includes Claude Code', 'Node.js 20 or newer on your computer', 'About 2 GB of free disk space'];
const BASE = ['Claude skill (SKILL.md)', 'Scene library', 'Style reference frames', 'Step-by-step walkthrough'];

const demoTemplates: Template[] = (
  [
    {
      slug: 'stick-story',
      name: 'Stick Story',
      tagline: 'Hand-drawn stick figures that act out an idea, line by line.',
      description:
        'Simple stick-figure scenes on a clean background, one small action per sentence of narration. Friendly, fast to make and easy to follow, for explaining everyday science, habits and history.',
      categories: ['education', 'science', 'lifestyle'],
      format: 'Both',
      style: 'Illustrated',
      bestFor: 'Narrated explainers',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: [...BASE, 'Caption style'],
      example: {
        topic: 'Why do we yawn?',
        beats: [
          'Hook: you might yawn reading this',
          'The old oxygen theory, and why it fails',
          'The brain-cooling idea',
          'Why yawns spread between people',
          'Payoff: the yawn you just did',
        ],
      },
      preview: 'caption',
      hue: 190,
    },
    {
      slug: 'case-file',
      name: 'Case File',
      tagline: 'Documents, dates and pinned evidence that build a case scene by scene.',
      description:
        'A dark desk-and-dossier look. Dates slide along a timeline, documents are highlighted line by line, and every scene leaves room for the source of the claim it shows.',
      categories: ['true-crime', 'business', 'celebrity'],
      format: 'Long-form',
      style: 'Investigative',
      bestFor: 'Investigations and timelines',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: [...BASE, 'Source-line style'],
      example: {
        topic: 'How a famous fraud came apart',
        beats: [
          'Cold open: the day it collapsed',
          'The promise that drew people in',
          'The first document that did not add up',
          'Who noticed, and when',
          'The ending, dated and sourced',
        ],
      },
      preview: 'timeline',
      hue: 350,
    },
    {
      slug: 'source-cards',
      name: 'Source Cards',
      tagline: 'Every claim on screen carries its study, author and year.',
      description:
        'A calm, clinical look for health and science topics. Each key claim appears with a reference card, so viewers can see where a statement comes from without leaving the video.',
      categories: ['health', 'science', 'education'],
      format: 'Both',
      style: 'Clinical',
      bestFor: 'Evidence-led health and science',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: [...BASE, 'Reference card style'],
      preview: 'lowerthird',
      hue: 160,
    },
    {
      slug: 'route-line',
      name: 'Route Line',
      tagline: 'Animated maps that trace a journey, a border or a front line.',
      description:
        'Muted maps with a glowing route that draws itself, labelled stops and a moving date. Built for expeditions, migrations, wars and supply chains.',
      categories: ['history', 'true-crime', 'business'],
      format: 'Long-form',
      style: 'Cartographic',
      bestFor: 'Journeys and geography',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: [...BASE, 'Map styling guide'],
      preview: 'map',
      hue: 210,
    },
    {
      slug: 'archive-reel',
      name: 'Archive Reel',
      tagline: 'Black-and-white photographs, slow pushes and dated captions.',
      description:
        'A quiet documentary look for archival material: film grain, slow camera moves over photographs and a credit line for every image you use.',
      categories: ['history', 'documentary', 'science'],
      format: 'Long-form',
      style: 'Archival',
      bestFor: 'Historical documentaries',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: [...BASE, 'Image credit style'],
      preview: 'docu',
      hue: 40,
    },
    {
      slug: 'big-number',
      name: 'Big Number',
      tagline: 'Huge counting figures that make one number land.',
      description:
        'Depth, distance, weight and time shown as large counting numbers, gauges and meters. You supply the figure and its source; Claude stages it.',
      categories: ['fitness', 'science', 'automotive'],
      format: 'Both',
      style: 'Data-forward',
      bestFor: 'Scale and comparison videos',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: BASE,
      preview: 'counter',
      hue: 190,
    },
    {
      slug: 'level-climb',
      name: 'Level Climb',
      tagline: 'A ladder of levels with a progress rail that climbs as you go.',
      description:
        'A clear structure for “every level of” and ranked videos. Each level gets its own card, and a rail on the side shows how far the viewer has climbed.',
      categories: ['fitness', 'celebrity', 'education', 'entertainment'],
      format: 'Long-form',
      style: 'Structured',
      bestFor: 'Levels and rankings',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: BASE,
      example: {
        topic: 'Every level of sleep',
        beats: [
          'Hook: the level almost nobody reaches',
          'Level 1: falling asleep',
          'Levels 2 to 4: light to deep sleep',
          'The final level and why it matters',
          'Recap on the progress rail',
        ],
      },
      preview: 'split',
      hue: 20,
    },
    {
      slug: 'blueprint',
      name: 'Blueprint',
      tagline: 'Technical line drawings that label every moving part.',
      description:
        'Engineering-drawing scenes with callouts, leader lines and cutaways, for explaining how a machine, a body part or a system actually works.',
      categories: ['technology', 'automotive', 'health', 'luxury', 'science'],
      format: 'Long-form',
      style: 'Technical',
      bestFor: 'How-it-works explainers',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: BASE,
      example: {
        topic: 'How a mechanical watch keeps time',
        beats: [
          'Hook: a watch with no battery',
          'The mainspring stores the energy',
          'The escapement releases it in ticks',
          'The balance wheel keeps the beat',
          'Cutaway recap with every part labelled',
        ],
      },
      preview: 'chart',
      hue: 222,
    },
    {
      slug: 'data-pulse',
      name: 'Data Pulse',
      tagline: 'Charts that build on cue, always with a source footer.',
      description:
        'Line, bar and area charts that draw themselves in time with the narration, for money, markets and trends. Every chart carries the source of its data.',
      categories: ['finance', 'business', 'education'],
      format: 'Both',
      style: 'Data-forward',
      bestFor: 'Money and trend videos',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: [...BASE, 'Chart style guide'],
      preview: 'chart',
      hue: 145,
    },
    {
      slug: 'gallery-light',
      name: 'Gallery Light',
      tagline: 'Slow light sweeps and fine type for long, calm documentaries.',
      description:
        'A restrained, premium look with soft light passing over objects and elegant chapter titles. Suited to luxury, design and biography stories.',
      categories: ['documentary', 'luxury', 'entertainment', 'lifestyle'],
      format: 'Long-form',
      style: 'Cinematic',
      bestFor: 'Premium documentaries',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: [...BASE, 'Chapter title style'],
      preview: 'title',
      hue: 262,
    },
    {
      slug: 'caption-punch',
      name: 'Caption Punch',
      tagline: 'Bold word-by-word captions and a hook card for vertical video.',
      description:
        'A fast Shorts style: a hook card in the first second, word-timed captions and safe areas respected, for 30 to 60 second explainers.',
      categories: ['lifestyle', 'entertainment', 'fitness', 'education'],
      format: 'Shorts',
      style: 'Bold',
      bestFor: 'Short-form explainers',
      access: 'premium',
      price: 1500, // owner set PKR 1,500 for every template (2026-11-30)
      worksWith: CODE,
      needs: NEEDS,
      includes: [...BASE, 'Hook card style'],
      example: {
        topic: 'Why do cats purr?',
        beats: [
          'Hook card: it is not always happiness',
          'What the purr actually is',
          'Purring when hurt or stressed',
          'One-line payoff and loop back',
        ],
      },
      preview: 'caption',
      hue: 330,
    },
  ] satisfies Omit<Template, 'status' | 'order'>[]
).map(t);

/** Records pushed into /content/templates replace the demo set entirely. */
export const templates: Template[] = pushedTemplates.length ? pushedTemplates : demoTemplates;

export const templateBySlug = (slug: string) => templates.find((x) => x.slug === slug);

export const allWorksWith = [...new Set(templates.flatMap((x) => x.worksWith))].sort();
export const freeTemplates = templates.filter((x) => x.access === 'free');
export const allStyles = [...new Set(templates.map((x) => x.style))].sort();

/** Premium templates that can be bought on their own. */
export const forSale = templates.filter((x) => x.access === 'premium' && x.price);
