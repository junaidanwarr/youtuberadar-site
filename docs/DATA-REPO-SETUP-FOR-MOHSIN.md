# Connecting utube-radar to the Utube Radar website

For: Mohsin (owner of the private repo `Moshsin1991/utube-radar`, who manages the niche data and the templates)

Every Monday at 9:00 AM Pakistan time, the Utube Radar website copies the niche and template files
from your repo and publishes them on utuberadar.com. Because your repo is private, the website needs
a read-only key from you. It can only read the files; it can never change anything in your repo.

There are two parts: (1) make the key, (2) keep the files in the right folders and format.
Part 1 is a one-time job of about 5 minutes.

---

## Part 1: Make a read-only access token

1. Sign in to GitHub as **Moshsin1991**.
2. Click your profile picture (top right) and choose **Settings**.
3. In the left menu, scroll to the bottom and click **Developer settings**.
4. Click **Personal access tokens**, then **Fine-grained tokens**.
5. Click **Generate new token**.
6. Fill in the form:
   - **Token name:** `utube-radar website (read-only)`
   - **Expiration:** choose a date (for example 1 year), and **note it down**. On that date the
     Monday updates stop until you make a new token.
   - **Resource owner:** `Moshsin1991`
   - **Repository access:** choose **Only select repositories**, then pick **utube-radar** only.
7. Under **Permissions → Repository permissions**, find **Contents** and set it to **Read-only**.
   Leave every other permission as it is ("Metadata: Read-only" is added automatically; that is fine).
8. Click **Generate token** at the bottom.
9. Copy the token now (it starts with `github_pat_`). GitHub shows it only once.
10. Send it to Junaid **privately** (a direct message, not a group). After Junaid confirms he has saved
    it, delete the message.

Do **not** add it to any file in your repo, and do not post it anywhere public.

If the token ever leaks, or when it expires: repeat steps 1-9 and send the new one to Junaid.
To cut the website off at any time: open the token in the same page and click **Delete**.

---

## Part 2: Keep data.json as it is

Nothing needs to change in your repo. Every Monday the website reads `data.json` from the `main`
branch and turns it into one niche page per category, e.g. `utuberadar.com/niches/history-breakout-channels/`,
with every channel in a table (name and link, subscribers, monthly views, videos, median views,
first video date, top video).

What the website relies on, so please keep these the same:

- `metadata.generated`: the date of the update (`YYYY-MM-DD`). It is shown as the research date.
- `niches`: a list of `{ "category": "...", "channels": [...] }`.
- `category` names that match the website's categories: Health, Fitness, True Crime, History,
  Celebrity, Automotive, Technology, Finance, Business, Science, Luxury, Documentary, Education,
  Lifestyle, Entertainment, **Plant** (shown as Plants). A category with another name is skipped.
- For each channel: `name` and a `url` starting with `https://www.youtube.com/`. A channel without
  either is skipped. `status` other than `active` is skipped too.
- Numbers (`subs`, `monthly_views`, `median_views`, `videos`) as plain numbers. `"N/A"` is fine:
  it shows as a dash.

Everything in `data.json` is shown publicly on the website, so never put student names, emails or
phone numbers in it.

If something in the file breaks these rules badly enough that the site cannot be built, nothing is
published that week, the website stays as it was, and Junaid gets an email with the reason.

---

## Part 3: Adding a Claude editing template

Each template has two parts, and both go in your repo:

```
utube-radar/
  data.json
  templates/                 <- the shop listing (shown publicly on the website)
    case-file.json
  template-files/            <- the paid files (only buyers can download them)
    case-file/
      case-file-template.zip
      walkthrough.pdf
```

For each new template:

1. **Make it and test it** in Claude Code on a real topic.
2. **Put its files** in `template-files/<name>/`, for example `template-files/case-file/`.
   - Use lowercase letters, numbers and hyphens in `<name>`.
   - Each file must be **under 100 MB** (GitHub's limit). Zip folders before adding them.
   - File names should not start with a dot.
3. **Write its listing** as `templates/<name>.json`, with the **same** `<name>`. Copy
   `template.example.json` and fill it in. Always use `"access": "premium"`, `"price": 1500` and
   `"status": "published"`. `categories` must be from the category list above, written in lowercase
   with hyphens (e.g. `true-crime`).
4. **Commit and push.**
   - **The files** can be downloaded by buyers straight away: the website fetches them from your repo
     at the moment a buyer clicks download, using your read-only token. They never become public.
   - **The listing** appears on the website at the next Monday update, or sooner if Junaid runs the
     update by hand.

### Click by click, on the GitHub website

**A. Prepare on your computer.** Make this folder layout (example for a template called `case-file`):

```
template-files/
  case-file/
    case-file-template.zip
    walkthrough.pdf
```

**B. Upload the files.**

1. Open **github.com/Moshsin1991/utube-radar**.
2. Click **Add file** → **Upload files**.
3. Drag the whole **`template-files`** folder from your computer onto the page. GitHub keeps the
   folders inside it.
4. Wait until every file shows as uploaded. Under **Commit changes**, type a message such as
   `Add Case File template files`.
5. Click **Commit changes**.

The website accepts files up to 100 MB, but the GitHub website only uploads files **up to 25 MB**.
For a bigger file, use GitHub Desktop (free) or ask Junaid.

**C. Add the listing.**

1. Back on **github.com/Moshsin1991/utube-radar**, click **Add file** → **Create new file**.
2. In the name box, type `templates/case-file.json`. Typing the `/` makes the `templates` folder.
3. Paste the listing (fill-in example below) into the big box and change the text to describe your
   template.
4. Click **Commit changes...** → **Commit changes**.

Listing example:

```json
{
  "name": "Case File",
  "status": "published",
  "tagline": "Documents, dates and pinned evidence that build a case scene by scene.",
  "description": "A dark desk-and-dossier look. Dates slide along a timeline and documents are highlighted line by line. Suited to investigations, company collapses and true crime.",
  "categories": ["true-crime", "business"],
  "format": "Long-form",
  "style": "Investigative",
  "bestFor": "Investigations and timelines",
  "access": "premium",
  "price": 1500,
  "worksWith": ["Claude Code"],
  "needs": ["A paid Claude plan that includes Claude Code", "Node.js 20 or newer"],
  "includes": ["Claude skill (SKILL.md)", "Scene library", "Style reference frames", "Step-by-step walkthrough"],
  "example": {
    "topic": "A topic this template really made",
    "beats": ["Hook", "First point", "Second point", "Payoff"]
  },
  "video": "https://www.youtube.com/watch?v=...",
  "order": 1
}
```

Rules for the listing:

- `format`: `Long-form`, `Shorts` or `Both`.
- `categories`: lowercase with hyphens, from: health, fitness, true-crime, history, celebrity,
  automotive, technology, finance, business, science, luxury, documentary, education, lifestyle,
  entertainment, plants.
- `example` (optional): 2 to 8 short beats from a video the template really made.
- `video` and `image` (optional): a public link to a preview made with the template. Remove the line
  if you have none.
- `order`: 1, 2, 3... sets the order on the templates page.
- Lengths: `name` up to 60 characters, `tagline` up to 90, `description` up to 600, `bestFor` up to 80.

**D. Check.** Ask Junaid to run the update (or wait for Monday). If a listing has a mistake, the
update stops, the website stays as it was, and Junaid gets the exact field to fix.

To update a template, replace its files in `template-files/<name>/`; buyers get the new version on
their next download. To remove one, delete both its listing and its folder.

**Important:** the first real listing replaces all the demonstration templates on the website, so it
is best to add your real templates together rather than one at a time.

Never put template files anywhere else in the repo, and never inside `templates/`: everything in
`templates/` and `data.json` is published.

---

## Part 4: What Junaid does (for reference)

1. Saves your token in the website repo: **youtuberadar-site → Settings → Secrets and variables →
   Actions → New repository secret**, name `DATA_REPO_TOKEN`.
2. Pushes the weekly-update workflow to GitHub.
3. Saves the same token in Cloudflare (youtuberadar → Settings → Variables and secrets → Secret
   `DATA_REPO_TOKEN`), so the website can fetch template files for buyers.
4. Runs it once by hand (**Actions → Weekly data update → Run workflow**) to confirm it can read
   your repo, then lets it run every Monday.
