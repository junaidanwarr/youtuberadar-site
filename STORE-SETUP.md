# Store setup: accounts, checkout, downloads, newsletter

How the commercial side of utuberadar.com works and what has to be switched on.

## How it fits together

- **The store sells one thing**, a **membership term** (`src/data/offers.ts`): PKR 6,500 for 4 calendar months.
- **Members pay by bank transfer, Easypaisa or JazzCash** into your own accounts. There is no payment gateway: the
  member sends the money, then submits the transaction ID on `/pay/`.
- **You confirm each payment** on `/admin/` after checking it against your statement. Approving starts the term.
- **The site** runs the accounts, payments, the member library and the downloads, using Cloudflare Pages
  Functions (`/functions`, shared code in `/server`, payment logic in `server/payments.ts`).
- **Sign-in** is passwordless: a 6-digit code (and a one-tap link) emailed through **Resend**. The code is typed on the
  same page, so it works even when the email opens in a different browser. 5 wrong codes burn it.
- **Cloudflare D1** (`DB`) stores accounts, sessions, submitted payments, confirmed payments, the download log and
  newsletter sign-ups. Tables are created automatically on first use.
- **Cloudflare R2** (`FILES`) stores the paid files.

Buying:

1. The member signs in and clicks **Become a member**, which opens `/pay/`.
2. `/pay/` shows your account details (only to signed-in members) and a form for the method, transaction ID, sender
   name, sender account or mobile number, payment date, and an optional payment screenshot. Screenshots are shrunk in
   the browser (max 1800 px, under 1.2 MB), stored in D1 (`payment_proofs`), and only admins can open them.
3. The submission is saved as **pending**. Admins get an email if Resend is set up.
4. On `/admin/` (also the **Payments** link in the menu, with a red count of waiting payments) you tap **Received,
   approve** twice (term starts), **Not received, reject** with a preset or written reason the member sees, or later
   **Mark as refunded**. The member's waiting page turns green by itself within about 20 seconds of approval.
   The member gets an email for approve and reject if Resend is set up.

How terms are worked out (`server/terms.ts`):

- A term starts at the moment you approve the payment and ends exactly 4 calendar months later, same time of day
  (UTC). A shorter target month clamps to its last day: 31 Oct + 4 months = 28 Feb (29 in a leap year).
- Approving a payment while the member's term is still running queues the new term to start the instant the current
  one ends.
- Approving after a term has ended starts a fresh term at that moment.
- Access ends automatically at the end of the last paid term. Nothing renews by itself.
- Marking a payment refunded removes its term at once, and any later terms are re-laid in order.
- A transaction ID can only be submitted once per method (a rejected one can be resubmitted), and a member can have
  only one payment waiting at a time.

Each part switches on by itself once configured; until then the site shows "not available yet" instead of
broken buttons (`/api/status` reports what is on).

## Switch-on checklist

Because `wrangler.toml` exists, the dashboard only accepts **secrets** for this project. Add every value below as
type **Secret** (Pages project, Settings, Variables and Secrets, Production), then redeploy.

### 1. Database (D1)
Create a D1 database named `utuberadar` (Cloudflare dashboard: Storage & databases, D1) and put its ID in
`wrangler.toml` under `[[d1_databases]]`. Accounts, payments and the newsletter need this.

### 2. Sign-in email (Resend)
1. Create a free account at resend.com and add the domain `utuberadar.com`.
2. Add the DNS records Resend shows to the Cloudflare DNS for `utuberadar.com`, and wait for "Verified".
3. Create an API key with "Sending access".
4. Add it as the secret `RESEND_API_KEY`.

`EMAIL_FROM` in `wrangler.toml` must use the verified domain.

### 3. Who can approve payments
Add the secret `ADMIN_EMAILS`: the email(s) you sign in with, comma-separated. Those accounts can open `/admin/`
and see a "Review member payments" link on their account page.

### 4. Where members send money
Add the details for each method you accept. A method appears on `/pay/` only when its title and number are set, so
you can start with just one.

| Secret | Example meaning |
| --- | --- |
| `PAY_BANK_NAME` | Bank name, e.g. Meezan Bank |
| `PAY_BANK_TITLE` | Account title exactly as the bank shows it |
| `PAY_BANK_ACCOUNT` | Account number (optional if you give an IBAN) |
| `PAY_BANK_IBAN` | IBAN (optional if you give an account number) |
| `PAY_EASYPAISA_TITLE` | Name on the Easypaisa account |
| `PAY_EASYPAISA_NUMBER` | Easypaisa mobile account number |
| `PAY_JAZZCASH_TITLE` | Name on the JazzCash account |
| `PAY_JAZZCASH_NUMBER` | JazzCash mobile account number |

These are kept out of git on purpose and are shown only to signed-in members.

### Reviewing payments
Open `https://utuberadar.com/admin/` while signed in with an admin email. For each pending payment, find the
transaction ID on your bank or wallet statement and check the amount and sender, then Approve or Reject. If you
refund someone, send the money back first, then press **Mark refunded**.

### 5. File storage (R2)
1. Enable R2 for the Cloudflare account (it asks for a payment method; the free tier covers small libraries).
2. Create a bucket `utuberadar-files`.
3. Uncomment the `[[r2_buckets]]` block in `wrangler.toml`.
4. Upload files as `niches/<slug>/<file>` and `templates/<slug>/<file>`. Every file under an item's folder
   is offered for download to its owners.

### 6. Legal pages
Fill in `src/data/legal.ts` (operator name, country, refund window), have the three pages reviewed, then set
`reviewed: true` to remove the draft notice.

## What only you can do

These need your accounts, payment details or secrets, so they are not automated: the Resend account and API
key, your bank and wallet details, the admin email, checking each payment against your statement, enabling R2,
and the legal review.

## Testing locally

```bash
npm run build
npx wrangler pages dev dist --port 8788 --r2 FILES=utuberadar-files
```

Create `.dev.vars` (never committed) with:

```
DEV_SHOW_LOGIN_LINK=1
ADMIN_EMAILS=admin@example.test
PAY_EASYPAISA_TITLE=TEST ACCOUNT
PAY_EASYPAISA_NUMBER=0300-0000000
```

`DEV_SHOW_LOGIN_LINK` shows the sign-in link on screen instead of emailing it, and only works on localhost.
Sign in as any email, submit a payment on `/pay/`, then sign in as `admin@example.test` and approve it on `/admin/`.

## Reading the data

Newsletter sign-ups, payments and accounts are in the D1 console (dashboard, D1, `utuberadar`, Console), e.g.
`SELECT email, created_at FROM subscribers ORDER BY created_at DESC;` or
`SELECT email, method, reference, status FROM payment_claims ORDER BY created_at DESC;`
