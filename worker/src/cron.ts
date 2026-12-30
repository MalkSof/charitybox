import type { Env } from './env'
import { auditStmt } from './lib/audit'
import { decrypt } from './lib/crypto'
import { all, run } from './lib/db'
import { deleteCustomHostname } from './lib/domains'
import { findPaymentByReference, refreshCredentials, storeCredentials } from './lib/mercadopago'
import { getCheckoutSession, orgStripeKey } from './lib/stripe'
import { now } from './lib/util'
import { applyDonationPayment, applyStripeSession } from './routes/webhooks'

/** Tareas diarias. Cada una aislada: si una falla, las demás corren igual. */
export async function runDailyJobs(env: Env) {
  const jobs: [string, () => Promise<void>][] = [
    ['expire-domains', () => expireDomains(env)],
    ['refresh-mp-tokens', () => refreshMpTokens(env)],
    ['reconcile-donations', () => reconcileDonations(env)],
    ['reconcile-stripe', () => reconcileStripe(env)],
    ['prune-tokens', async () => void (await run(env, 'DELETE FROM api_tokens WHERE expires_at < ?', now()))],
  ]
  for (const [name, job] of jobs) {
    try {
      await job()
    } catch (e) {
      console.error(`cron ${name} falló`, e instanceof Error ? e.message : e)
    }
  }
}

/** Dominios propios sin pago vigente vuelven a usar solo el subdominio. */
export async function expireDomains(env: Env) {
  const rows = await all(env, "SELECT id, cf_custom_hostname_id FROM organizations WHERE custom_domain_status = 'active' AND custom_domain_paid_until < ?", now())
  for (const o of rows) {
    await deleteCustomHostname(env, o.cf_custom_hostname_id)
    await env.DB.batch([
      env.DB.prepare("UPDATE organizations SET custom_domain_status = 'expired', cf_custom_hostname_id = NULL, custom_domain_verified_at = NULL, updated_at = ? WHERE id = ?").bind(now(), o.id),
      auditStmt(env, { action: 'custom_domain.expired', organizationId: o.id, subjectType: 'organization', subjectId: o.id }),
    ])
  }
}

/** Renueva credenciales OAuth de MercadoPago que vencen en los próximos 15 días. */
export async function refreshMpTokens(env: Env) {
  const limit = new Date(Date.now() + 15 * 86400_000).toISOString()
  const rows = await all(env, 'SELECT id, mp_refresh_token_enc FROM organizations WHERE mp_refresh_token_enc IS NOT NULL AND mp_token_expires_at < ?', limit)
  for (const o of rows) {
    const cred = await refreshCredentials(env, await decrypt(o.mp_refresh_token_enc, env.ENCRYPTION_KEY))
    if (cred) await storeCredentials(env, o.id, cred)
  }
}

/** Concilia donaciones pendientes de los últimos 3 días por si se perdió algún webhook. */
export async function reconcileDonations(env: Env) {
  const since = new Date(Date.now() - 3 * 86400_000).toISOString()
  const rows = await all(
    env,
    `SELECT d.uuid, o.* FROM donations d JOIN organizations o ON o.id = d.organization_id
      WHERE d.status IN ('pending', 'in_process') AND d.provider = 'mercadopago' AND d.created_at >= ? AND o.mp_access_token_enc IS NOT NULL LIMIT 200`,
    since,
  )
  for (const r of rows) {
    const token = await decrypt(r.mp_access_token_enc, env.ENCRYPTION_KEY)
    const payment = await findPaymentByReference(env, token, r.uuid)
    if (payment?.external_reference) await applyDonationPayment(env, r, payment)
  }
}

/** Lo mismo con Stripe. Los débitos bancarios pueden tardar hasta dos semanas en confirmarse. */
export async function reconcileStripe(env: Env) {
  const since = new Date(Date.now() - 15 * 86400_000).toISOString()
  const rows = await all(
    env,
    `SELECT d.stripe_session_id, o.* FROM donations d JOIN organizations o ON o.id = d.organization_id
      WHERE d.status IN ('pending', 'in_process') AND d.stripe_session_id IS NOT NULL AND d.created_at >= ? AND o.stripe_key_enc IS NOT NULL LIMIT 200`,
    since,
  )
  for (const r of rows) {
    const session = await getCheckoutSession(env, await orgStripeKey(env, r), r.stripe_session_id)
    if (session) await applyStripeSession(env, r, session)
  }
}
