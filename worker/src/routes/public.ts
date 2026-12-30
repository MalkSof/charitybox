import { Hono } from 'hono'
import type { AppEnv, Env } from '../env'
import { adsConfig, appUrl, isLocal } from '../env'
import { all, one, run, type Row } from '../lib/db'
import { fail, invalid } from '../lib/errors'
import { getLogo } from '../lib/logos'
import { createPreference, orgAccessToken } from '../lib/mercadopago'
import { COUNTRIES, currencyLimits, moneyText, paymentMethods, STRIPE_CURRENCIES } from '../lib/money'
import { clientIp, limit, limitByIp } from '../lib/ratelimit'
import { createCheckoutSession, orgStripeKey } from '../lib/stripe'
import { customDomainIsLive, isValidSlug, orgFromHost, publicUrl, subdomainHost, subdomainsEnabled } from '../lib/tenant'
import { fromCents, now, toCents, uuid } from '../lib/util'
import { body, optionalEmail, optionalText, parse, z } from '../lib/validation'

export const logoUrl = (key: string | null) => (key ? `/api/public/logos/${encodeURIComponent(key)}` : null)

export const publicRoutes = new Hono<AppEnv>()

publicRoutes.get('/config', (c) => {
  const env = c.env
  return c.json({
    base_domain: env.BASE_DOMAIN,
    subdomains: subdomainsEnabled(env),
    ads: adsConfig(env),
    custom_domain: {
      price: Number(env.CUSTOM_DOMAIN_PRICE),
      currency: env.CURRENCY,
      period_months: Number(env.CUSTOM_DOMAIN_MONTHS),
      cname_target: env.CNAME_TARGET,
    },
    donations: { min_amount: Number(env.MIN_DONATION) },
    mercadopago_oauth: !!env.MP_CLIENT_ID,
    // Cada institución conecta su propia cuenta de Stripe: no depende de credenciales de la plataforma.
    stripe: true,
    stripe_currencies: STRIPE_CURRENCIES,
    countries: Object.entries(COUNTRIES).map(([code, x]) => ({ code, ...x })),
    visitor_country: c.req.header('cf-ipcountry') ?? null,
  })
})

publicRoutes.get('/slug-availability', limitByIp('PUBLIC_LIMITER'), async (c) => {
  const slug = (c.req.query('slug') ?? '').toLowerCase().slice(0, 63)
  const valid = isValidSlug(slug)
  const taken = valid && !!(await one(c.env, 'SELECT 1 FROM organizations WHERE slug = ?', slug))
  return c.json({ slug, valid, available: valid && !taken })
})

const pub = new Hono<AppEnv>()
pub.use('*', limitByIp('PUBLIC_LIMITER'))

pub.get('/resolve', async (c) => {
  const host = (c.req.query('host') ?? '').slice(0, 253)
  const org = host ? await orgFromHost(c.env, host) : null
  if (!org) fail(404, 'No encontrada.')
  return c.json({ slug: org!.slug })
})

async function activeOrg(env: Env, slug: string): Promise<Row> {
  const org = await one(env, 'SELECT * FROM organizations WHERE slug = ? AND is_active = 1 AND deleted_at IS NULL', slug)
  if (!org) fail(404, 'No encontramos esta alcancía.')
  return org!
}

/** Todo lo que muestra la alcancía. Lo usan la API y el HTML de la página (pages.ts). */
export async function publicOrganization(env: Env, org: Row) {
  const campaigns = await all(
    env,
    `SELECT c.*, COALESCE(SUM(CASE WHEN d.currency = ? THEN d.amount_cents END), 0) AS raised_cents, COUNT(d.id) AS donors_count
       FROM campaigns c LEFT JOIN donations d ON d.campaign_id = c.id AND d.status = 'approved'
      WHERE c.organization_id = ? AND c.deleted_at IS NULL AND c.is_active = 1 AND (c.ends_at IS NULL OR c.ends_at > ?)
      GROUP BY c.id ORDER BY c.sort_order, c.id`,
    org.currency, org.id, now(),
  )
  const others = await all(
    env,
    `SELECT campaign_id, currency, SUM(amount_cents) AS total FROM donations
      WHERE organization_id = ? AND status = 'approved' AND currency != ? GROUP BY campaign_id, currency`,
    org.id, org.currency,
  )
  const methods = paymentMethods(env, org)
  const recent = await all(
    env,
    `SELECT donor_name, is_anonymous, amount_cents, currency, message, paid_at, campaign_id FROM donations
      WHERE organization_id = ? AND status = 'approved' ORDER BY paid_at DESC LIMIT 10`,
    org.id,
  )

  return {
    organization: {
      name: org.name,
      slug: org.slug,
      description: org.description,
      primary_color: org.primary_color,
      logo_url: logoUrl(org.logo_key),
      website: org.website,
      contact_email: org.contact_email,
      currency: org.currency,
      accepts_payments: methods.length > 0,
      payment_methods: methods.map((m) => {
        const { min, suggested } = currencyLimits(env, m.currency)
        return { ...m, min_amount: min, suggested_amounts: suggested, test: m.provider === 'stripe' && !org.stripe_livemode }
      }),
      public_url: publicUrl(env, org),
    },
    campaigns: campaigns.map((x) => ({
      id: x.id,
      title: x.title,
      slug: x.slug,
      description: x.description,
      goal_amount: fromCents(x.goal_amount_cents),
      raised: fromCents(x.raised_cents),
      // Lo donado en otra moneda va aparte: pesos y dólares nunca se suman.
      raised_other: others.filter((o) => o.campaign_id === x.id).map((o) => ({ currency: o.currency, amount: fromCents(o.total) })),
      donors_count: x.donors_count,
      suggested_amounts: x.suggested_amounts ? JSON.parse(x.suggested_amounts) : currencyLimits(env, org.currency).suggested,
      ends_at: x.ends_at,
    })),
    recent_donations: recent.map((d) => ({
      name: d.is_anonymous || !d.donor_name ? 'Anónimo' : d.donor_name,
      amount: fromCents(d.amount_cents),
      currency: d.currency,
      message: d.is_anonymous ? null : d.message,
      paid_at: d.paid_at,
      campaign_id: d.campaign_id,
    })),
    ads: adsConfig(env),
  }
}

pub.get('/organizations/:slug', async (c) => c.json(await publicOrganization(c.env, await activeOrg(c.env, c.req.param('slug')))))

/**
 * Título del pago: es lo que la institución ve en la actividad y los mails de MercadoPago o Stripe. Si eligió un
 * nombre propio va primero, para reconocer sus donaciones aunque el texto se corte.
 */
function paymentTitle(org: Row, campaign: Row | null): string {
  if (org.payment_label) return [org.payment_label, campaign?.title].filter(Boolean).join(' - ')
  return `${campaign?.title ?? (org.locale === 'en' ? 'Donation' : 'Donación')} - ${org.name}`
}

pub.post('/organizations/:slug/donations', async (c) => {
  await limit(c.env, 'DONATION_LIMITER', clientIp(c))
  const env = c.env
  const org = await activeOrg(env, c.req.param('slug'))

  const data = parse(
    z.object({
      campaign_id: z.coerce.number().int().positive().nullable().optional(),
      amount: z.coerce.number().positive('Elegí un monto.'),
      provider: z.enum(['mercadopago', 'stripe']).optional(),
      donor_name: optionalText(120),
      donor_email: optionalEmail(),
      message: optionalText(500),
      is_anonymous: z.boolean().optional().default(false),
      return_url: optionalText(500),
    }),
    await body(c.req),
  )
  const methods = paymentMethods(env, org)
  if (!methods.length) fail(422, 'Esta institución todavía no recibe donaciones online.')
  const method = data.provider ? methods.find((m) => m.provider === data.provider)! : methods[0]
  if (!method) fail(422, 'Esta institución no recibe donaciones con ese medio de pago.')
  const { min, max } = currencyLimits(env, method.currency)
  if (data.amount < min) invalid('amount', `El monto mínimo es ${moneyText(min, method.currency)}.`)
  if (data.amount > max) invalid('amount', 'El monto es demasiado alto.')

  let campaign: Row | null = null
  if (data.campaign_id) {
    // Scoping: la alcancía tiene que ser de esta institución y estar abierta
    campaign = await one(
      env,
      `SELECT * FROM campaigns WHERE id = ? AND organization_id = ? AND deleted_at IS NULL AND is_active = 1
         AND (ends_at IS NULL OR ends_at > ?)`,
      data.campaign_id, org.id, now(),
    )
    if (!campaign) fail(422, 'La alcancía no está disponible.')
  }

  const ref = uuid()
  const amountCents = toCents(data.amount)
  const ts = now()
  await run(
    env,
    `INSERT INTO donations (uuid, organization_id, campaign_id, amount_cents, currency, provider, donor_name, donor_email, message, is_anonymous, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    ref, org.id, campaign?.id ?? null, amountCents, method.currency, method.provider, data.donor_name ?? null, data.donor_email ?? null,
    data.message ?? null, data.is_anonymous ? 1 : 0, ts, ts,
  )

  const thanksUrl = safeReturnUrl(env, org, data.return_url ?? null)
  const backUrl = thanksUrl + '?' + new URLSearchParams({ donacion: ref })
  try {
    if (method.provider === 'stripe') {
      const session = await createCheckoutSession(env, await orgStripeKey(env, org), {
        title: paymentTitle(org, campaign),
        amountCents,
        currency: method.currency,
        reference: ref,
        successUrl: backUrl,
        // Si se arrepiente vuelve a la alcancía, no a la página de gracias.
        cancelUrl: thanksUrl.replace(/\/gracias$/, '') || publicUrl(env, org),
        payerEmail: data.donor_email,
      })
      await run(env, 'UPDATE donations SET stripe_session_id = ?, updated_at = ? WHERE uuid = ?', session.id, now(), ref)
      return c.json({ donation: ref, checkout_url: session.url }, 201)
    }
    const pref = await createPreference(env, await orgAccessToken(env, org), {
      title: paymentTitle(org, campaign),
      amount: amountCents / 100,
      currency: env.CURRENCY,
      externalReference: ref,
      notificationUrl: `${appUrl(env)}/api/webhooks/mercadopago/donations/${org.uuid}`,
      backUrl,
      payerEmail: data.donor_email,
      payerName: data.donor_name,
    })
    await run(env, 'UPDATE donations SET mp_preference_id = ?, updated_at = ? WHERE uuid = ?', pref.id, now(), ref)
    return c.json({ donation: ref, checkout_url: pref.init_point }, 201)
  } catch (e) {
    await run(env, "UPDATE donations SET status = 'cancelled', updated_at = ? WHERE uuid = ?", now(), ref)
    throw e
  }
})

pub.get('/donations/:uuid', async (c) => {
  const id = c.req.param('uuid')
  if (!/^[0-9a-f-]{36}$/i.test(id)) fail(404, 'No encontrada.')
  const d = await one(
    c.env,
    `SELECT d.status, d.amount_cents, d.currency, d.provider, o.name, o.thank_you_message, o.primary_color, o.logo_key FROM donations d
       JOIN organizations o ON o.id = d.organization_id WHERE d.uuid = ?`,
    id,
  )
  if (!d) fail(404, 'No encontrada.')
  return c.json({
    status: d!.status,
    amount: fromCents(d!.amount_cents),
    currency: d!.currency,
    provider: d!.provider,
    organization: d!.name,
    thank_you_message: d!.thank_you_message,
    primary_color: d!.primary_color,
    logo_url: logoUrl(d!.logo_key),
  })
})

pub.get('/logos/:key', async (c) => {
  const key = c.req.param('key')
  if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/.test(key)) fail(404, 'No encontrado.')
  const logo = await getLogo(c.env, key)
  if (!logo) fail(404, 'No encontrado.')
  return new Response(logo!.body, {
    headers: {
      'Content-Type': logo!.mime,
      // Cada subida genera una clave nueva: el contenido de una clave nunca cambia.
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  })
})

publicRoutes.route('/public', pub)

/** Solo se vuelve al subdominio/dominio de la institución o al dominio principal (evita open redirect). */
function safeReturnUrl(env: Env, org: Row, url: string | null): string {
  const fallback = `${publicUrl(env, org)}/gracias`
  if (!url) return fallback
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return fallback
  }
  const allowed = [subdomainHost(env, org.slug), env.BASE_DOMAIN, customDomainIsLive(org) ? org.custom_domain : null]
  if (isLocal(env)) allowed.push('localhost')
  if (!['http:', 'https:'].includes(parsed.protocol) || !allowed.includes(parsed.hostname)) return fallback
  return `${parsed.origin}${parsed.pathname}`
}
