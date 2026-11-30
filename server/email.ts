import type { Env } from './env';
import { LOGIN_TOKEN_MINUTES } from './auth';

export const emailConfigured = (env: Env) => !!env.RESEND_API_KEY && !!env.EMAIL_FROM;

/** Where replies go: the sending address (login@) has no inbox. */
const replyTo = (env: Env) => env.EMAIL_REPLY_TO || undefined;

/** Sends the sign-in code and link through Resend (https://resend.com). */
export async function sendLoginEmail(env: Env, to: string, link: string, code: string): Promise<void> {
  const text = [
    `Your Utube Radar sign-in code is ${code}`,
    '',
    `Type it on the sign-in page, or open this link. Both work once and expire in ${LOGIN_TOKEN_MINUTES} minutes:`,
    link,
    '',
    'If you did not ask to sign in, you can ignore this email.',
  ].join('\n');
  const html = `
<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#111">
  <h1 style="font-size:20px;font-weight:600">Your Utube Radar sign-in code</h1>
  <p style="font-size:34px;letter-spacing:8px;font-weight:700;margin:18px 0">${code}</p>
  <p>Type this code on the sign-in page. It works once and expires in ${LOGIN_TOKEN_MINUTES} minutes.</p>
  <p>Or sign in with one tap:</p>
  <p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#111;color:#fff;border-radius:999px;text-decoration:none">Sign in</a></p>
  <p style="font-size:13px;color:#555">If you did not ask to sign in, you can ignore this email.</p>
</div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], reply_to: replyTo(env), subject: `${code} is your Utube Radar sign-in code`, text, html }),
  });
  if (!res.ok) {
    console.error('resend failed', res.status, await res.text().catch(() => ''));
    throw new Error('email_send_failed');
  }
}

/** Plain notification email. Silently skipped when email is not configured. */
export async function sendNotice(env: Env, to: string[], subject: string, lines: string[]): Promise<void> {
  if (!emailConfigured(env) || !to.length) return;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111">${lines
    .map((l) => (l ? `<p>${esc(l).replace(/(https?:\/\/\S+)/g, '<a href="$1">$1</a>')}</p>` : ''))
    .join('')}</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to, reply_to: replyTo(env), subject, text: lines.join('\n'), html }),
  }).catch(() => null);
  if (!res?.ok) console.error('notice email failed', res?.status);
}
