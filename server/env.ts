/// <reference types="@cloudflare/workers-types" />

/**
 * Runtime bindings for the Pages Functions in /functions.
 *
 * Bindings (wrangler.toml):
 *   DB     D1 database: accounts, sessions, payments, subscribers
 *   FILES  R2 bucket: paid files (optional; the private data repo is used instead when DATA_REPO_TOKEN is set)
 *   ASSETS the built static site (provided by Pages)
 *
 * Secrets (Cloudflare dashboard -> Pages project -> Settings -> Variables, type "Secret"):
 *   RESEND_API_KEY  sends sign-in and payment emails
 *   ADMIN_EMAILS    comma-separated emails allowed to open /admin/ and approve payments
 *   DATA_REPO_TOKEN read-only GitHub token for the private data repo; paid files are
 *                   downloaded from its template-files/<slug>/ folders (server/files.ts)
 *
 * Payment details shown to signed-in members on /pay/. Kept out of git on
 * purpose; set them as variables (or secrets) in the Pages project. A method
 * appears only when its title and number are both set.
 *   PAY_BANK_NAME, PAY_BANK_TITLE, PAY_BANK_ACCOUNT, PAY_BANK_IBAN
 *   PAY_EASYPAISA_TITLE, PAY_EASYPAISA_NUMBER
 *   PAY_JAZZCASH_TITLE, PAY_JAZZCASH_NUMBER
 *
 * Plain variables (wrangler.toml [vars]):
 *   EMAIL_FROM   e.g. "Utube Radar <login@utuberadar.com>"
 *   SITE_URL     e.g. "https://utuberadar.com"
 */
export interface Env {
  DB?: D1Database;
  FILES?: R2Bucket;
  ASSETS: Fetcher;
  RESEND_API_KEY?: string;
  ADMIN_EMAILS?: string;
  EMAIL_FROM?: string;
  /** Replies to site emails go here, e.g. hello@utuberadar.com. */
  EMAIL_REPLY_TO?: string;
  SITE_URL?: string;
  PAY_BANK_NAME?: string;
  PAY_BANK_TITLE?: string;
  PAY_BANK_ACCOUNT?: string;
  PAY_BANK_IBAN?: string;
  PAY_EASYPAISA_TITLE?: string;
  PAY_EASYPAISA_NUMBER?: string;
  PAY_JAZZCASH_TITLE?: string;
  PAY_JAZZCASH_NUMBER?: string;
  /** Read-only token for the private data repo that holds the paid files. */
  DATA_REPO_TOKEN?: string;
  /** owner/name of that repo; default Moshsin1991/utube-radar. */
  DATA_REPO?: string;
  /** Branch to read; default the repo's default branch. */
  DATA_BRANCH?: string;
  /** Local development only: return the sign-in link in the API response. Ignored unless the host is localhost. */
  DEV_SHOW_LOGIN_LINK?: string;
}

export type Ctx = EventContext<Env, string, Record<string, unknown>>;
