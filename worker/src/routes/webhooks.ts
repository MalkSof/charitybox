import { Hono, type Context } from 'hono'
import type { AppEnv, Env } from '../env'
import { appUrl, DONATION_STATUSES } from '../env'
import { auditStmt } from '../lib/audit'
import { permissionsFor } from '../lib/auth'
import { b64url, decrypt, encrypt, unb64 } from '../lib/crypto'
import { one, run, type Row } from '../lib/db'
import { exchangeCode, getPayment, orgAccessToken, platformToken, storeCredentials, validSignature } from '../lib/mercadopago'
import { canUseMercadoPago } from '../lib/money'
import { validStripeSignature } from '../lib/stripe'
import { addMonths, now } from '../lib/util'

/**
 * Notificaciones de MercadoPago. Nunca se confía en el cuerpo recibido: se toma solo el id
 * del pago y se lo consulta a la API con el token que corresponde.
 */
export const webhookRoutes = new Hono<AppEnv>()

async function paymentId(c: Context<AppEnv>): Promise<string | null> {
  const q = c.req.query()
  let payload: Row = {}
  try {
    payload = (await c.req.json()) as Row
  } catch {
    /* MercadoPago a veces notifica solo por query string */
  }
  const type = payload.type ?? q.type ?? q.topic
  if (type !== undefined && type !== 'payment') return null
  const id = payload.data?.id ?? q['data.id'] ?? q.data_id ?? q.id
  return id != null && /^\d+$/.test(String(id)) ? String(id) : null
}

/** Aplica el estado de un pago de MercadoPago a una donación. Usado por el webhook y la conciliación diaria. */
export async function applyDonationPayment(env: Env, org: Row, payment: Row, req?: Request) {
  const donation = await one(env, 'SELECT * FROM donations WHERE uuid = ? AND organization_id = ?', String(payment.external_reference), org.id)
  if (!donation) return

  // El monto cobrado tiene que coincidir con el de la donación
  if (Math.round(Number(payment.transaction_amount ?? 0) * 100) !== donation.amount_cents) {
    await auditStmt(env, { action: 'donation.amount_mismatch', organizationId: org.id, subjectType: 'donation', subjectId: donation.id, after: { mp_payment_id: String(payment.id) } }, req).run()
    return
  }

  const status = (DONATION_STATUSES as readonly string[]).includes(payment.status) ? payment.status : 'pending'
  if (status === donation.status && donation.mp_payment_id === String(payment.id)) return

  const paidAt = status === 'approved' ? (donation.paid_at ?? now()) : donation.paid_at
  await env.DB.batch([
    env.DB.prepare('UPDATE donations SET status = ?, mp_payment_id = ?, paid_at = ?, updated_at = ? WHERE id = ?')
      .bind(status, String(payment.id), paidAt, now(), donation.id),
    auditStmt(env, {
      action: 'donation.status_changed', organizationId: org.id, subjectType: 'donation', subjectId: donation.id,
      before: { status: donation.status }, after: { status, mp_payment_id: String(payment.id) },
    }, req),
  ])
}

webhookRoutes.post('/webhooks/mercadopago/donations/:orgUuid', async (c) => {
  const env = c.env
  const id = await paymentId(c)
  const org = await one(env, 'SELECT * FROM organizations WHERE uuid = ?', c.req.param('orgUuid'))
  if (!org || !id || !org.mp_access_token_enc) return c.body(null, 200)
  if (!(await validSignature(env, c.req.header('x-signature'), c.req.header('x-request-id'), id))) return c.body(null, 401)

  const payment = await getPayment(env, await orgAccessToken(env, org), id)
  if (payment?.external_reference) await applyDonationPayment(env, org, payment, c.req.raw)
  return c.body(null, 200)
})

// --- Stripe ---

async function setStripeStatus(env: Env, donation: Row, status: string, paymentId: string | null, req?: Request) {
  const paidAt = status === 'approved' ? (donation.paid_at ?? now()) : donation.paid_at
  // "AND status = ?": si dos avisos llegan a la vez, el segundo no pisa al primero.
  const res = await run(
    env, 'UPDATE donations SET status = ?, stripe_payment_id = COALESCE(?, stripe_payment_id), paid_at = ?, updated_at = ? WHERE id = ? AND status = ?',
    status, paymentId, paidAt, now(), donation.id, donation.status,
  )
  if (!res.meta.changes) return
  await auditStmt(env, {
    action: 'donation.status_changed', organizationId: donation.organization_id, subjectType: 'donation', subjectId: donation.id,
    before: { status: donation.status }, after: { status, stripe_payment_id: paymentId ?? donation.stripe_payment_id },
  }, req).run()
}

/**
 * Aplica el estado de un Checkout de Stripe a su donación. Los avisos pueden llegar repetidos o desordenados:
 * un pago ya resuelto (aprobado, devuelto, contracargo) no vuelve atrás.
 */
export async function applyStripeSession(env: Env, org: Row, session: Row, paymentFailed = false, req?: Request) {
  const donation = await one(env, 'SELECT * FROM donations WHERE stripe_session_id = ? AND organization_id = ?', String(session.id), org.id)
  if (!donation || ['approved', 'refunded', 'charged_back'].includes(donation.status)) return
  const paymentId = typeof session.payment_intent === 'string' ? session.payment_intent : null

  if (session.payment_status === 'paid') {
    if (session.amount_total !== donation.amount_cents || String(session.currency).toUpperCase() !== donation.currency) {
      await auditStmt(env, { action: 'donation.amount_mismatch', organizationId: org.id, subjectType: 'donation', subjectId: donation.id, after: { stripe_session_id: session.id } }, req).run()
      return
    }
    return setStripeStatus(env, donation, 'approved', paymentId, req)
  }
  if (paymentFailed) return setStripeStatus(env, donation, 'rejected', paymentId, req)
  if (donation.status !== 'pending') return
  if (session.status === 'expired') return setStripeStatus(env, donation, 'cancelled', paymentId, req)
  if (session.status === 'complete') return setStripeStatus(env, donation, 'in_process', paymentId, req)
}

/** Devoluciones y contracargos: llegan con el id del pago, no con el del checkout. */
async function applyStripeReversal(env: Env, org: Row, paymentId: unknown, status: string, req: Request) {
  if (typeof paymentId !== 'string') return
  const donation = await one(env, 'SELECT * FROM donations WHERE stripe_payment_id = ? AND organization_id = ?', paymentId, org.id)
  if (donation && donation.status !== status) await setStripeStatus(env, donation, status, paymentId, req)
}

/** El cuerpo se usa solo si la firma es válida: la hace Stripe con un secreto propio de cada institución. */
webhookRoutes.post('/webhooks/stripe/:orgUuid', async (c) => {
  const env = c.env
  const raw = await c.req.text()
  const org = await one(env, 'SELECT * FROM organizations WHERE uuid = ?', c.req.param('orgUuid'))
  if (!org?.stripe_webhook_secret_enc) return c.body(null, 200)
  if (!(await validStripeSignature(await decrypt(org.stripe_webhook_secret_enc, env.ENCRYPTION_KEY), c.req.header('stripe-signature'), raw))) return c.body(null, 400)

  const event = JSON.parse(raw) as { type: string; data: { object: Row } }
  const obj = event.data.object
  if (event.type.startsWith('checkout.session.')) await applyStripeSession(env, org, obj, event.type.endsWith('async_payment_failed'), c.req.raw)
  // Una devolución parcial no cambia el estado: "refunded" es true recién cuando se devolvió todo.
  else if (event.type === 'charge.refunded' && obj.refunded) await applyStripeReversal(env, org, obj.payment_intent, 'refunded', c.req.raw)
  else if (event.type === 'charge.dispute.funds_withdrawn') await applyStripeReversal(env, org, obj.payment_intent, 'charged_back', c.req.raw)
  else if (event.type === 'charge.dispute.funds_reinstated') await applyStripeReversal(env, org, obj.payment_intent, 'approved', c.req.raw)
  return c.body(null, 200)
})

/** Aplica un pago a la plataforma (dominio personalizado). */
export async function applyPlatformPayment(env: Env, payment: Row, req?: Request) {
  const pp = await one(env, 'SELECT * FROM platform_payments WHERE uuid = ?', String(payment.external_reference))
  if (!pp || pp.status === 'approved') return
  if (Math.round(Number(payment.transaction_amount ?? 0) * 100) !== pp.amount_cents) return

  const status = String(payment.status ?? 'pending')
  if (status !== 'approved') {
    await run(env, 'UPDATE platform_payments SET status = ?, mp_payment_id = ?, updated_at = ? WHERE id = ?', status, String(payment.id), now(), pp.id)
    return
  }

  const org = (await one(env, 'SELECT * FROM organizations WHERE id = ?', pp.organization_id))!
  const from = org.custom_domain_paid_until && org.custom_domain_paid_until > now() ? org.custom_domain_paid_until : now()
  const paidUntil = addMonths(from, pp.period_months)
  const domainStatus = org.custom_domain_verified_at ? 'active' : 'pending_dns'

  // El batch es una transacción: si llegan dos notificaciones a la vez, la segunda ya ve el pago
  // aprobado y no vuelve a extender el período.
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE organizations SET custom_domain_paid_until = ?, custom_domain_status = ?, updated_at = ?
        WHERE id = ? AND EXISTS (SELECT 1 FROM platform_payments WHERE id = ? AND status != 'approved')`,
    ).bind(paidUntil, domainStatus, now(), org.id, pp.id),
    env.DB.prepare("UPDATE platform_payments SET status = 'approved', mp_payment_id = ?, paid_at = ?, updated_at = ? WHERE id = ?")
      .bind(String(payment.id), now(), now(), pp.id),
    auditStmt(env, { action: 'custom_domain.paid', organizationId: org.id, subjectType: 'organization', subjectId: org.id, after: { paid_until: paidUntil } }, req),
  ])
}

webhookRoutes.post('/webhooks/mercadopago/platform', async (c) => {
  const env = c.env
  const id = await paymentId(c)
  if (!id || !env.MP_PLATFORM_ACCESS_TOKEN) return c.body(null, 200)
  if (!(await validSignature(env, c.req.header('x-signature'), c.req.header('x-request-id'), id))) return c.body(null, 401)

  const payment = await getPayment(env, platformToken(env), id)
  if (payment?.external_reference) await applyPlatformPayment(env, payment, c.req.raw)
  return c.body(null, 200)
})

// --- "Conectar con MercadoPago" (OAuth) ---

export const oauthRedirectUri = (env: Env) => `${appUrl(env)}/api/mercadopago/oauth/callback`

export async function makeOAuthState(env: Env, orgId: number, userId: number): Promise<string> {
  const json = JSON.stringify({ org: orgId, user: userId, exp: Date.now() + 15 * 60_000 })
  return b64url(new TextEncoder().encode(await encrypt(json, env.ENCRYPTION_KEY)))
}

async function readOAuthState(env: Env, state: string): Promise<{ org: number; user: number; exp: number } | null> {
  try {
    const raw = new TextDecoder().decode(unb64(state.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (state.length % 4)) % 4)))
    return JSON.parse(await decrypt(raw, env.ENCRYPTION_KEY))
  } catch {
    return null
  }
}

/**
 * MercadoPago redirige el navegador acá sin token de sesión: la autenticidad la da el
 * "state" cifrado (AES-GCM) y de vida corta.
 */
webhookRoutes.get('/mercadopago/oauth/callback', async (c) => {
  const env = c.env
  const base = appUrl(env)
  const code = c.req.query('code') ?? ''
  const state = await readOAuthState(env, (c.req.query('state') ?? '').slice(0, 2000))
  if (!code || code.length > 255 || !state || state.exp < Date.now()) return c.redirect(`${base}/panel?mp=error`)

  const member = await one(
    env,
    `SELECT o.id, o.slug, o.country, ou.role FROM organizations o JOIN organization_user ou ON ou.organization_id = o.id
      WHERE o.id = ? AND ou.user_id = ? AND o.deleted_at IS NULL`,
    state.org, state.user,
  )
  if (!member || !permissionsFor(member.role).includes('mercadopago.gestionar') || !canUseMercadoPago(member)) return c.redirect(`${base}/panel?mp=error`)

  const cred = await exchangeCode(env, code, oauthRedirectUri(env))
  if (!cred) return c.redirect(`${base}/panel/${member.slug}/cobros?mp=error`)

  await storeCredentials(env, member.id, cred)
  await auditStmt(env, { action: 'mercadopago.connected', userId: state.user, organizationId: member.id, subjectType: 'organization', subjectId: member.id, after: { method: 'oauth' } }, c.req.raw).run()
  return c.redirect(`${base}/panel/${member.slug}/cobros?mp=ok`)
})
