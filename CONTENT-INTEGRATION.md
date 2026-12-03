# Content integration

How a separate data repository publishes niches and templates to this website.

## How it works

1. The data repository, **Moshsin1991/utube-radar** (private), holds the Radar's `data.json`:
   breakout YouTube channels grouped by category. `scripts/radar-to-niches.mjs` turns it into one
   niche record per category (`content/niches/<category>-breakout-channels.json`) with a channel
   table. Ready-made records in `niches/` and `templates/` folders, described below, are also
   accepted.
2. Every **Monday at 09:00 Pakistan time**, this repo's Action `.github/workflows/pull-data.yml`
   copies those files into `content/niches/` and `content/templates/`, builds the site to check
   them, and commits only if the build passes.
3. That commit makes Cloudflare Pages rebuild and publish the site.

If any file is invalid, nothing is committed, the live site keeps last week's content, and the run
fails, so GitHub emails the owner of this repo the error (it names the file and field). Fix the file
in the data repo, then either wait for next Monday or run it now: **Actions -> Weekly data update ->
Run workflow**.

The sync is a mirror. A file deleted in the data repo is deleted here, and its page disappears.

### One-time setup

The data repo is private, so this repo needs permission to read it:

1. Someone with access to `Moshsin1991/utube-radar` creates a fine-grained personal access token:
   GitHub -> Settings -> Developer settings -> Fine-grained tokens -> Generate new token.
   Resource owner: `Moshsin1991`. Repository access: only `utube-radar`.
   Permissions: **Contents: Read-only** (nothing else). Pick an expiry and note the date.
2. In this repo: Settings -> Secrets and variables -> Actions -> New repository secret.
   Name `DATA_REPO_TOKEN`, value the token.
3. Only if the data repo uses other folder names or branch: on the Variables tab add
   `DATA_NICHES_DIR`, `DATA_TEMPLATES_DIR` or `DATA_BRANCH`.

When the token expires, the weekly run fails with a "not found" error until a new token is saved.

## Everything pushed is public

This is a static site with no login. Every field in every pushed file is published and can be read
by anyone, including in the page source. **Push only what should be visible without paying.**

Paid material (the full research file, the Claude template files) must
not go through this channel. It belongs in the private R2 bucket (see `STORE-SETUP.md`), where
Premium Members download it from their account.

## Demo records

While `content/niches/` has no `.json` files the site shows its built-in demonstration niches.
The first pushed niche replaces the whole demo set. Templates work the same way, independently.

## Niche file: `content/niches/<slug>.json`

The file name is the URL: `sleep-science.json` becomes `/niches/sleep-science/`.
Lowercase letters, digits and hyphens only. Full example: `docs/examples/niche.example.json`.

| Field | Required | Notes |
| --- | --- | --- |
| `title` | yes | Up to 90 characters |
| `category` | yes | A category slug, see below |
| `status` | yes | `published` or `demo` |
| `researchDate` | if published | `YYYY-MM-DD`, not in the future |
| `summary` | yes | Up to 220 characters |
| `intro` | yes | One paragraph |
| `sources` | if published | Array of `{ label, url, checked? }`; `url` must be http(s) |
| `sections` | yes | Array of `{ id, statements, title? }` |
| `relatedTemplates` | no | Template slugs; unknown slugs are dropped |
| `order` | no | Lower comes first in "Editor's order" |

Section `id` values, each used at most once: `market`, `audience`, `subniches`, `ideas`, `formats`,
`competition`, `monetization`. They are displayed in that order whatever order you send.

Each statement is `{ "text": "...", "evidence": "...", "source": 0 }`.

| `evidence` | Meaning | `source` |
| --- | --- | --- |
| `verified` | Checked against a cited source on the research date | required |
| `estimate` | Derived from data; say the method in the text | required |
| `editorial` | Your qualitative assessment | optional |
| `pending` | Not researched; no claim made | optional |

`source` is the zero-based position in the record's `sources` array.

## Template file: `content/templates/<slug>.json`

A template is a **Claude editing template**: a video style packaged so Claude can turn a member's
topic into a script, a storyboard and finished scenes. It is not a project file for editing
software. Full example: `docs/examples/template.example.json`.

| Field | Required | Notes |
| --- | --- | --- |
| `name` | yes | Up to 60 characters |
| `status` | yes | `published` or `demo` |
| `tagline` | yes | One line that sums up the look, up to 90 characters |
| `description` | yes | Up to 600 characters |
| `categories` | yes | One or more category slugs |
| `format` | yes | `Long-form`, `Shorts` or `Both` |
| `style` | yes | Look label, e.g. `Archival`, `Investigative` |
| `bestFor` | yes | The kind of video it suits, up to 80 characters |
| `access` | yes | Use `premium`: every template on the site is paid (bought on its own, or included in Premium Membership). `free` still exists but is not used |
| `price` | yes | Whole PKR, e.g. `1500`: the one-time price to buy this template on its own. Leave it out and the template shows "Not on sale yet". Not allowed on free templates |
| `worksWith` | yes | Where it runs, e.g. `["Claude Code"]`; becomes the "Works with" filter |
| `needs` | yes | What the member needs, e.g. `"A paid Claude plan that includes Claude Code"` |
| `includes` | yes | What is in the download, e.g. `"Claude skill (SKILL.md)"` |
| `example` | no | `{ "topic": "...", "beats": [...] }`: a real storyboard the template produced, 2 to 8 beats of up to 140 characters. Shown publicly |
| `video` | no | A short clip made with the template: an `https://` URL or a site path. Shown instead of `example` |
| `image` | no | Preview image: an `https://` URL, or a site path such as `/previews/x.jpg` |
| `preview` | no | Drawn illustration used when there is no `image`: `timeline`, `lowerthird`, `map`, `docu`, `counter`, `split`, `caption`, `chart`, `title` |
| `hue` | no | 0-360 accent colour; defaults to the first category's colour |
| `order` | no | Lower comes first |

Only the description goes in the JSON. The template files (the skill, scene library, references,
walkthrough) stay in the private data repo in `template-files/<slug>/`, flat with no subfolders and
under 100 MB each. The website fetches them from there with `DATA_REPO_TOKEN` when a buyer downloads
(`server/files.ts`); they are never copied into this repo. Members download them from their
account once bought, or during a Premium Membership term.

Keep `example` and `video` honest: use output the template really produced, not a mock-up.

## Category slugs

`health`, `fitness`, `true-crime`, `history`, `celebrity`, `automotive`, `technology`, `finance`,
`business`, `science`, `luxury`, `documentary`, `education`, `lifestyle`, `entertainment`, `plants`.

To add a category, add a row to `src/data/categories.ts` in this repo first.

## Rules the build enforces

A record that breaks a rule fails the build, and the error names the file and field. Nothing is
published from a failed build, so the live site keeps its previous content.

- Unknown category, bad slug, missing required field, wrong type, or over-length text.
- A `published` niche without a `researchDate` or without any `sources`.
- A `verified` or `estimate` statement without a valid `source`.
- A `demo` niche containing `verified` or `estimate` statements.
- A research or source date in the future.
- A template without `access`, `worksWith`, `needs` or `includes`, an `example` outside 2 to 8 beats, or a `video` that is not https:// or a site path.

The build cannot check that a figure is true. It only guarantees that every factual claim points at
a dated source a reader can follow.

## Search engines

Detail pages for `demo` records are `noindex`; `published` records are indexable. The sitemap still
excludes all detail pages: remove the `filter` in `astro.config.mjs` once real records are live.

## Testing locally

Drop a file into `content/niches/` or `content/templates/` and run:

```bash
npm run build
```
