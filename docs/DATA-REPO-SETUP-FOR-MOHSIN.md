# Connecting utube-radar to the Utube Radar website

For: Mohsin (owner of the private repo `Moshsin1991/utube-radar`)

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

## Part 2: How to lay out the files in utube-radar

The website reads two folders at the top level of the repo, on its default branch (`main`):

```
utube-radar/
  niches/
    sleep-science-explainers.json
    financial-fraud-case-files.json
  templates/
    case-file.json
    stick-story.json
```

Rules:

- **One JSON file per niche or template.** The file name becomes the web address:
  `niches/sleep-science-explainers.json` becomes `utuberadar.com/niches/sleep-science-explainers/`.
  Use lowercase letters, numbers and hyphens only.
- **Only `.json` files in those two folders are used.** Anything else (README, images, notes) is
  ignored. Other folders in the repo are ignored too.
- **Deleting a file removes that page** from the website at the next Monday update.
- **The fields each file needs** are listed in `CONTENT-INTEGRATION.md`, with full examples in
  `niche.example.json` and `template.example.json` (Junaid will send you these three files).
- **Everything in these files is shown publicly** on the website. Do not put paid material
  (the actual template files, the full research) in this repo. Those are uploaded separately.

If your repo already uses different folder names or another branch, tell Junaid the names. The
website can be pointed at them without you moving anything.

### If a file has a mistake

The website checks every file before publishing. If one file is wrong (a missing field, a wrong
category, text too long), **nothing** from that week is published, the website stays as it was, and
Junaid gets an email naming the file and the field. Fix it in your repo, and it goes out the next
Monday, or sooner if Junaid runs the update by hand.

---

## Part 3: What Junaid does (for reference)

1. Saves your token in the website repo: **youtuberadar-site → Settings → Secrets and variables →
   Actions → New repository secret**, name `DATA_REPO_TOKEN`.
2. Pushes the weekly-update workflow to GitHub.
3. Runs it once by hand (**Actions → Weekly data update → Run workflow**) to confirm it can read
   your repo, then lets it run every Monday.
