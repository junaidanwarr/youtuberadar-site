import type { Ctx } from '../../../server/env';
import { handle, json, fail, readJson, requireSameOrigin, siteUrl, HttpError } from '../../../server/http';
import { getUser } from '../../../server/auth';
import { allow, ensureSchema } from '../../../server/db';
import { loadCatalog } from '../../../server/catalog';
import { payMethods, normaliseRef, adminEmails, METHOD_NAMES, itemName, type MethodId } from '../../../server/payments';
import { sendNotice } from '../../../server/email';

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Largest screenshot accepted. The page shrinks images before upload, so real ones are far smaller. */
const MAX_PROOF_BYTES = 1_200_000;

/** Recognises JPEG, PNG and WebP by their first bytes; anything else is refused. */
function imageType(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Reads the form: multipart (with an optional `screenshot` file) or plain JSON. */
async function readClaim(request: Request): Promise<{ body: Record<string, unknown>; proof: { mime: string; bytes: Uint8Array } | null }> {
  if (!(request.headers.get('content-type') ?? '').includes('multipart/form-data')) return { body: await readJson(request), proof: null };
  if (Number(request.headers.get('content-length') ?? 0) > MAX_PROOF_BYTES + 20_000) throw new HttpError(413, 'proof_too_large');
  const form = await request.formData();
  const body: Record<string, unknown> = {};
  for (const k of ['item', 'method', 'reference', 'senderName', 'senderAccount', 'paidOn']) body[k] = form.get(k);
  const file = form.get('screenshot');
  if (!file || typeof file === 'string' || file.size === 0) return { body, proof: null };
  if (file.size > MAX_PROOF_BYTES) throw new HttpError(413, 'proof_too_large');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = imageType(bytes);
  if (!mime) throw new HttpError(400, 'proof_not_image');
  return { body, proof: { mime, bytes } };
}

/**
 * POST /api/pay/claim { item, method, reference, senderName, senderAccount, paidOn, screenshot? }
 * item is 'membership' (the default) or 'template:<slug>' for one template.
 * A member reports a payment they have made. Nothing is unlocked until an
 * admin has checked it and approved it on /admin/.
 */
export const onRequestPost = ({ env, request }: Ctx) =>
  handle(async () => {
    requireSameOrigin(request);
    const user = await getUser(request, env);
    if (!user) return fail(401, 'sign_in_required');
    const db = env.DB!;
    await ensureSchema(db);

    const catalog = await loadCatalog(env, request);
    const methods = payMethods(env);
    if (!methods.length) return fail(503, 'payments_not_configured');

    const { body, proof } = await readClaim(request);
    // What is being paid for, and its price, always comes from the catalogue, never the form.
    const item = str(body.item, 80) || 'membership';
    let price: { amount: number; currency: string } | null = null;
    if (item === 'membership') price = catalog.offers.find((o) => o.id === 'membership')?.price ?? null;
    else if (item.startsWith('template:')) {
      const t = catalog.templates.find((x) => x.slug === item.slice(9));
      if (!t || t.access !== 'premium') return fail(400, 'bad_item');
      price = t.price ? { amount: t.price, currency: 'PKR' } : null;
    } else return fail(400, 'bad_item');
    if (!price) return fail(503, 'not_on_sale');
    const label = itemName(item, catalog.templates);
    const method = str(body.method, 20) as MethodId;
    if (!methods.some((m) => m.id === method)) return fail(400, 'bad_method');
    const reference = str(body.reference, 64);
    const ref = normaliseRef(reference);
    if (!/^[A-Z0-9]{4,40}$/.test(ref)) return fail(400, 'bad_reference');
    const senderName = str(body.senderName, 80);
    if (senderName.length < 2) return fail(400, 'bad_sender_name');
    const senderAccount = str(body.senderAccount, 40);
    if (!/^[0-9A-Za-z +*-]{3,40}$/.test(senderAccount)) return fail(400, 'bad_sender_account');
    const paidOn = str(body.paidOn, 10);
    const paidMs = Date.parse(`${paidOn}T00:00:00Z`);
    const now = Date.now();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || !Number.isFinite(paidMs) || paidMs > now + 86_400_000 || paidMs < now - 60 * 86_400_000)
      return fail(400, 'bad_paid_on');

    if (!(await allow(db, `claim:${user.id}`, 5, 3_600_000))) return fail(429, 'too_many_requests');
    const pending = await db
      .prepare(`SELECT COUNT(*) AS n FROM payment_claims WHERE user_id = ? AND item = ? AND status = 'pending'`)
      .bind(user.id, item)
      .first<{ n: number }>();
    if ((pending?.n ?? 0) > 0) return fail(409, 'claim_pending');
    if (item !== 'membership') {
      const owned = await db
        .prepare(`SELECT 1 FROM purchases WHERE offer_id = 'single-template' AND resource_slug = ? AND status = 'active' AND (user_id = ? OR email = ?)`)
        .bind(item.slice(9), user.id, user.email)
        .first();
      if (owned) return fail(409, 'already_owned');
    }

    const id = crypto.randomUUID();
    try {
      await db
        .prepare(
          `INSERT INTO payment_claims (id, user_id, email, item, method, reference, reference_norm, sender_name, sender_account, paid_on, amount, currency, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        )
        .bind(id, user.id, user.email, item, method, reference, ref, senderName, senderAccount, paidOn, price.amount, price.currency, now)
        .run();
      if (proof)
        await db
          .prepare('INSERT INTO payment_proofs (claim_id, mime, data, bytes, created_at) VALUES (?, ?, ?, ?, ?)')
          .bind(id, proof.mime, toBase64(proof.bytes), proof.bytes.length, now)
          .run();
    } catch (e) {
      if (String(e).includes('UNIQUE')) return fail(409, 'reference_used');
      throw e;
    }

    await sendNotice(env, adminEmails(env), `New ${METHOD_NAMES[method]} payment to verify: ${label}`, [
      `${user.email} reports a ${METHOD_NAMES[method]} payment of ${price.currency} ${price.amount} for: ${label}.`,
      `Transaction ID: ${reference}`,
      `Sender: ${senderName} (${senderAccount}), paid on ${paidOn}.${proof ? ' A payment screenshot is attached on the admin page.' : ' No screenshot attached.'}`,
      `Check it against your statement, then approve or reject it: ${siteUrl(env, request)}/admin/`,
    ]);
    return json({ ok: true, id });
  });
