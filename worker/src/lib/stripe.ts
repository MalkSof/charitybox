import type { Env } from '../env'
import { appUrl } from '../env'
import { decrypt, encrypt, hmacSha256Hex, timingSafeEqual } from './crypto'
import { run, type Row } from './db'
import { fail, invalid } from './errors'
import { http } from './http'
import { currencyLimits } from './money'
import { now, toCents, uuid } from './util'

/**
 * Stripe por institución: cada una carga una clave restringida (rk_) de su propia cuenta, con permiso solo
 * para crear cobros (Checkout Sessions) y su aviso (Webhook Endpoints). La plata nunca pasa por la plataforma.
 */
const API_VERSION = '2026-12-16.endive'
const EVENTS = [
  'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired',
  'charge.refunded', 'charge.dispute.funds_withdrawn', 'charge.dispute.funds_reinstated',
]

type Params = { [k: string]: string | number | Params | (string | number | Params)[] | null | undefined }

/** Stripe recibe formularios con claves anidadas: line_items[0][price_data][currency]=usd */
export function formEncode(params: Params): URLSearchParams {
  const out = new URLSearchParams()
  const walk = (key: string, v: unknown) => {
    if (v == null) return
    if (typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(`${key}[${k}]`, x)
    else out.append(key, String(v))
  }
  for (const [k, v] of Object.entries(params)) walk(k, v)
  return out
}

function stripeFetch(env: Env, key: string, method: string, path: string, params?: Params, idempotencyKey?: string) {
  const headers: Record<string, string> = { Authorization: `Bearer ${key}`, 'Stripe-Version': API_VERSION }
  if (params) headers['Content-Type'] = 'application/x-www-form-urlencoded'
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey
  return http(`${env.STRIPE_API_URL}${path}`, { method, headers, body: params ? formEncode(params).toString() : undefined })
}

/** Motivo de un rechazo para el log: solo códigos. El mensaje de Stripe puede repetir parte de la clave o datos del donante. */
async function rejectionReason(res: Response): Promise<string> {
  const e = ((await res.json().catch(() => null)) as Row | null)?.error
  return [e?.type, e?.code, e?.param].filter(Boolean).join(' | ') || 'sin detalle'
}

export interface CheckoutInput {
  title: string
  amountCents: number
  currency: string
  reference: string
  successUrl: string
  cancelUrl: string
  payerEmail?: string | null
}

const sessionParams = (p: CheckoutInput): Params => ({
  mode: 'payment',
  submit_type: 'donate',
  client_reference_id: p.reference,
  success_url: p.successUrl,
  cancel_url: p.cancelUrl,
  customer_email: p.payerEmail,
  line_items: [{ quantity: 1, price_data: { currency: p.currency.toLowerCase(), unit_amount: p.amountCents, product_data: { name: p.title.slice(0, 250) } } }],
  payment_intent_data: { description: p.title.slice(0, 250), metadata: { charitybox_donation: p.reference } },
})

export const orgStripeKey = (env: Env, org: Row): Promise<string> => decrypt(org.stripe_key_enc, env.ENCRYPTION_KEY)

export async function createCheckoutSession(env: Env, key: string, p: CheckoutInput): Promise<{ id: string; url: string }> {
  const res = await stripeFetch(env, key, 'POST', '/v1/checkout/sessions', sessionParams(p), p.reference)
  if (!res.ok) {
    console.error('Stripe checkout error', res.status, await rejectionReason(res))
    if (res.status === 401 || res.status === 403) fail(422, 'Esta institución todavía no puede recibir pagos por Stripe. Avisale para que revise su cuenta.')
    fail(502, 'No se pudo iniciar el pago con Stripe.')
  }
  const s = (await res.json()) as Row
  return { id: s.id, url: s.url }
}

export async function getCheckoutSession(env: Env, key: string, id: string): Promise<Row | null> {
  const res = await stripeFetch(env, key, 'GET', `/v1/checkout/sessions/${encodeURIComponent(id)}`)
  return res.ok ? ((await res.json()) as Row) : null
}

/** Best effort: si la clave vieja ya no sirve, el aviso queda en la cuenta de la institución y se ignora al llegar. */
export async function deleteWebhook(env: Env, org: Row) {
  if (!org.stripe_webhook_id || !org.stripe_key_enc) return
  try {
    await stripeFetch(env, await orgStripeKey(env, org), 'DELETE', `/v1/webhook_endpoints/${encodeURIComponent(org.stripe_webhook_id)}`)
  } catch {
    /* sin conexión con Stripe */
  }
}

/**
 * Prueba la clave antes de guardarla: abre un cobro mínimo (y lo cierra enseguida, sin que nadie pague) y
 * registra el aviso de pagos. Así los errores de permisos o de cuenta los ve el dueño y no un donante.
 */
export async function connectStripe(env: Env, org: Row, key: string, currency: string): Promise<{ livemode: boolean }> {
  const home = appUrl(env)
  const probe = await stripeFetch(env, key, 'POST', '/v1/checkout/sessions', sessionParams({
    title: 'Prueba de conexión de CharityBox', amountCents: toCents(currencyLimits(env, currency).min), currency,
    reference: uuid(), successUrl: home, cancelUrl: home,
  }))
  if (!probe.ok) {
    console.error('Stripe connect error', probe.status, await rejectionReason(probe))
    if (probe.status === 401) invalid('secret_key', 'Stripe no aceptó esa clave.')
    if (probe.status === 403) invalid('secret_key', 'A la clave le falta el permiso "Checkout Sessions" en Write.')
    if (probe.status >= 500) fail(502, 'Stripe no responde. Probá de nuevo en unos minutos.')
    invalid('secret_key', 'Esa cuenta de Stripe todavía no puede cobrar en esa moneda. Revisá en Stripe que esté activada.')
  }
  const session = (await probe.json()) as Row
  await stripeFetch(env, key, 'POST', `/v1/checkout/sessions/${encodeURIComponent(session.id)}/expire`, {}).catch(() => null)

  const hook = await stripeFetch(env, key, 'POST', '/v1/webhook_endpoints', {
    url: `${home}/api/webhooks/stripe/${org.uuid}`,
    enabled_events: EVENTS,
    api_version: API_VERSION,
    description: 'CharityBox: avisa cuando se acredita una donación',
  })
  if (!hook.ok) {
    console.error('Stripe webhook error', hook.status, await rejectionReason(hook))
    if (hook.status === 403) invalid('secret_key', 'A la clave le falta el permiso "Webhook Endpoints" en Write.')
    fail(502, 'No se pudo terminar la conexión con Stripe. Probá de nuevo.')
  }
  const { id, secret } = (await hook.json()) as { id: string; secret: string }

  await deleteWebhook(env, org)
  const livemode = key.startsWith('rk_live_')
  if (livemode) await cancelTestDonations(env, org.id)
  await run(
    env,
    `UPDATE organizations SET stripe_key_enc = ?, stripe_webhook_id = ?, stripe_webhook_secret_enc = ?, stripe_currency = ?, stripe_livemode = ?,
       stripe_connected_at = ?, currency = CASE WHEN country = 'AR' THEN currency ELSE ? END, updated_at = ? WHERE id = ?`,
    await encrypt(key, env.ENCRYPTION_KEY), id, await encrypt(secret, env.ENCRYPTION_KEY), currency, livemode ? 1 : 0, now(), currency, now(), org.id,
  )
  return { livemode }
}

/** Las donaciones hechas con una clave de prueba no son plata: dejan de contar al pasar a la clave real o al desconectar. */
export const cancelTestDonations = (env: Env, orgId: number) =>
  run(env, "UPDATE donations SET status = 'cancelled', paid_at = NULL, updated_at = ? WHERE organization_id = ? AND stripe_session_id LIKE 'cs\\_test\\_%' ESCAPE '\\'", now(), orgId)

/** Verifica Stripe-Signature (HMAC del cuerpo tal cual llegó) y descarta avisos de hace más de 5 minutos. */
export async function validStripeSignature(secret: string, header: string | undefined, rawBody: string): Promise<boolean> {
  const parts = (header ?? '').split(',').map((p) => p.trim().split('=', 2))
  const t = parts.find(([k]) => k === 't')?.[1]
  if (!t || !/^\d+$/.test(t) || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false
  const expected = await hmacSha256Hex(`${t}.${rawBody}`, secret)
  return parts.some(([k, v]) => k === 'v1' && !!v && timingSafeEqual(expected, v))
}
