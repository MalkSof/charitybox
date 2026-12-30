import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { appUrl, DONATION_STATUSES } from '../env'
import { audit } from '../lib/audit'
import { orgFor, requireAuth } from '../lib/auth'
import { all, one, run, updateSet, type Row } from '../lib/db'
import { createCustomHostname, deleteCustomHostname, isDomainReady } from '../lib/domains'
import { fail, invalid } from '../lib/errors'
import { apiLang } from '../lib/i18n'
import { deleteLogo, putLogo } from '../lib/logos'
import { authorizationUrl, createPreference, platformToken, storeCredentials, verifyToken } from '../lib/mercadopago'
import { canUseMercadoPago, COUNTRIES, currencyLimits, moneyText, paymentMethods, STRIPE_CURRENCIES } from '../lib/money'
import { cancelTestDonations, connectStripe, deleteWebhook } from '../lib/stripe'
import { customDomainIsLive, publicUrl, subdomainHost } from '../lib/tenant'
import { csvCell, fromCents, maskEmail, normalizeDomain, now, slugify, toCents, uuid } from '../lib/util'
import { body, email, optionalEmail, optionalText, optionalUrl, parse, requiredText, z } from '../lib/validation'
import { logoUrl } from './public'
import { makeOAuthState, oauthRedirectUri } from './webhooks'

export const panelRoutes = new Hono<AppEnv>()
panelRoutes.use('/organizations/*', requireAuth)

const presentDonation = (d: Row) => ({
  uuid: d.uuid,
  amount: fromCents(d.amount_cents),
  currency: d.currency,
  provider: d.provider,
  status: d.status,
  donor_name: d.donor_name,
  donor_email: maskEmail(d.donor_email),
  is_anonymous: !!d.is_anonymous,
  message: d.message,
  campaign: d.campaign_title ?? null,
  created_at: d.created_at,
  paid_at: d.paid_at,
})

const presentCampaign = (x: Row) => ({
  id: x.id,
  title: x.title,
  slug: x.slug,
  description: x.description,
  goal_amount: fromCents(x.goal_amount_cents),
  suggested_amounts: x.suggested_amounts ? JSON.parse(x.suggested_amounts) : null,
  is_active: !!x.is_active,
  ends_at: x.ends_at,
  sort_order: x.sort_order,
  raised: fromCents(x.raised_cents ?? 0),
  raised_other: x.other_json ? (JSON.parse(x.other_json) as Row[]).map((o) => ({ currency: o.c, amount: fromCents(o.t) })) : [],
  donors_count: x.donors_count ?? 0,
})

// ---------- Dashboard ----------
panelRoutes.get('/organizations/:slug/dashboard', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'dashboard.ver')
  const env = c.env
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString()
  const since = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 11, 1)).toISOString()

  const [stats, monthly, others, recent] = await Promise.all([
    one(
      env,
      `SELECT COALESCE(SUM(CASE WHEN status = 'approved' AND currency = ? THEN amount_cents END), 0) AS total,
              COUNT(CASE WHEN status = 'approved' THEN 1 END) AS count,
              COALESCE(SUM(CASE WHEN status = 'approved' AND currency = ? AND paid_at >= ? THEN amount_cents END), 0) AS this_month,
              COUNT(DISTINCT CASE WHEN status = 'approved' THEN donor_email END) AS donors,
              COUNT(CASE WHEN status IN ('pending', 'in_process') THEN 1 END) AS pending
         FROM donations WHERE organization_id = ?`,
      org.currency, org.currency, monthStart, org.id,
    ),
    all(
      env,
      `SELECT substr(paid_at, 1, 7) AS month, currency, SUM(amount_cents) AS total FROM donations
        WHERE organization_id = ? AND status = 'approved' AND paid_at >= ? GROUP BY month, currency`,
      org.id, since,
    ),
    all(
      env,
      `SELECT currency, SUM(amount_cents) AS total, SUM(CASE WHEN paid_at >= ? THEN amount_cents ELSE 0 END) AS this_month
         FROM donations WHERE organization_id = ? AND status = 'approved' AND currency != ? GROUP BY currency`,
      monthStart, org.id, org.currency,
    ),
    all(
      env,
      `SELECT d.*, c.title AS campaign_title FROM donations d LEFT JOIN campaigns c ON c.id = d.campaign_id
        WHERE d.organization_id = ? ORDER BY d.created_at DESC LIMIT 8`,
      org.id,
    ),
  ])

  const seriesFor = (currency: string) => {
    const byMonth = Object.fromEntries(monthly.filter((m) => m.currency === currency).map((m) => [m.month, m.total]))
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - (11 - i), 1))
      const key = d.toISOString().slice(0, 7)
      return { month: key, total: fromCents(byMonth[key] ?? 0) }
    })
  }

  return c.json({
    organization: {
      name: org.name,
      slug: org.slug,
      description: org.description,
      primary_color: org.primary_color,
      contact_email: org.contact_email,
      website: org.website,
      thank_you_message: org.thank_you_message,
      payment_label: org.payment_label,
      locale: org.locale,
      logo_url: logoUrl(org.logo_key),
      public_url: publicUrl(env, org),
      subdomain_url: publicUrl(env, { ...org, custom_domain: null }),
      country: org.country,
      currency: org.currency,
      mercadopago_connected: !!org.mp_access_token_enc,
      stripe_connected: !!org.stripe_key_enc,
      accepts_payments: paymentMethods(env, org).length > 0,
    },
    stats: {
      total: fromCents(stats!.total),
      count: stats!.count,
      this_month: fromCents(stats!.this_month),
      donors: stats!.donors,
      pending: stats!.pending,
      // Otras monedas, aparte: nunca se suman con la principal.
      other: others.map((o) => ({ currency: o.currency, total: fromCents(o.total), this_month: fromCents(o.this_month) })),
    },
    monthly: seriesFor(org.currency),
    monthly_other: others.map((o) => ({ currency: o.currency, months: seriesFor(o.currency) })),
    recent: recent.map(presentDonation),
  })
})

// ---------- Institución ----------
panelRoutes.put('/organizations/:slug', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'institucion.editar')
  const data = parse(
    z.object({
      name: requiredText(3, 120, 'El nombre').optional(),
      description: optionalText(2000),
      primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color inválido.').optional(),
      contact_email: optionalEmail(),
      website: optionalUrl(),
      thank_you_message: optionalText(500),
      payment_label: optionalText(60),
      locale: z.enum(['es', 'en']).optional(),
      country: z.string().refine((v) => Object.hasOwn(COUNTRIES, v), 'Elegí un país de la lista.').optional(),
    }),
    await body(c.req),
  )
  if (data.country && data.country !== org.country) await changeCountry(c.env, org, data.country)
  const fields = ['name', 'description', 'primary_color', 'contact_email', 'website', 'thank_you_message', 'payment_label', 'locale']
  const { sql, params } = updateSet(data, fields)
  if (sql) await run(c.env, `UPDATE organizations SET ${sql}, updated_at = ? WHERE id = ?`, ...params, now(), org.id)
  const changed = Object.keys(data).filter((k) => fields.includes(k) || k === 'country')
  await audit(c, {
    action: 'organization.updated', organizationId: org.id, subjectType: 'organization', subjectId: org.id,
    before: Object.fromEntries(changed.map((k) => [k, org[k]])), after: Object.fromEntries(changed.map((k) => [k, (data as Row)[k]])),
  })
  return c.json({ ok: true })
})

/** El país define cómo se cobra y la moneda de las metas: se puede corregir mientras no haya donaciones. */
async function changeCountry(env: AppEnv['Bindings'], org: Row, country: string) {
  if (country !== 'AR' && org.mp_access_token_enc) invalid('country', 'Primero desconectá MercadoPago: es solo para instituciones de Argentina.')
  if (await one(env, "SELECT 1 FROM donations WHERE organization_id = ? AND status NOT IN ('cancelled', 'rejected') LIMIT 1", org.id)) {
    invalid('country', 'El país no se puede cambiar porque la alcancía ya tiene donaciones.')
  }
  const currency = country === 'AR' ? env.CURRENCY : (org.stripe_currency ?? COUNTRIES[country].currency)
  await env.DB.batch([
    env.DB.prepare('UPDATE organizations SET country = ?, currency = ?, updated_at = ? WHERE id = ?').bind(country, currency, now(), org.id),
    // Los montos sugeridos de fábrica pasan a los de la moneda nueva.
    env.DB.prepare('UPDATE campaigns SET suggested_amounts = NULL WHERE organization_id = ? AND suggested_amounts = ?')
      .bind(org.id, JSON.stringify(currencyLimits(env, org.currency).suggested)),
  ])
}

/** Detecta el tipo real por los primeros bytes (no se confía en el nombre ni en el Content-Type). SVG no: puede tener scripts. */
function imageType(bytes: Uint8Array): { ext: string; mime: string } | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { ext: 'png', mime: 'image/png' }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' }
  if (String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return { ext: 'webp', mime: 'image/webp' }
  return null
}

panelRoutes.post('/organizations/:slug/logo', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'institucion.editar')
  const form = await c.req.formData().catch(() => null)
  const file = form?.get('logo')
  if (!file || typeof file === 'string') invalid('logo', 'Elegí una imagen.')
  const f = file as File
  if (f.size > 1024 * 1024) invalid('logo', 'La imagen no puede pesar más de 1 MB.')
  const bytes = new Uint8Array(await f.arrayBuffer())
  const type = imageType(bytes)
  if (!type) invalid('logo', 'La imagen tiene que ser PNG, JPG o WEBP.')

  // Ícono cuadrado para la pantalla de inicio (opcional; lo arma el panel en el navegador). iOS solo acepta PNG.
  const iconFile = form?.get('icon')
  let iconBytes: Uint8Array | null = null
  if (iconFile && typeof iconFile !== 'string') {
    if ((iconFile as File).size > 512 * 1024) invalid('logo', 'El ícono no puede pesar más de 512 KB.')
    iconBytes = new Uint8Array(await (iconFile as File).arrayBuffer())
    if (imageType(iconBytes)?.ext !== 'png') invalid('logo', 'El ícono tiene que ser PNG.')
  }

  const key = `${uuid()}.${type!.ext}`
  const iconKey = iconBytes ? `${uuid()}.png` : null
  await putLogo(c.env, key, bytes, type!.mime)
  if (iconBytes) await putLogo(c.env, iconKey!, iconBytes, 'image/png')
  await run(c.env, 'UPDATE organizations SET logo_key = ?, icon_key = COALESCE(?, icon_key), updated_at = ? WHERE id = ?', key, iconKey, now(), org.id)
  if (org.logo_key) await deleteLogo(c.env, org.logo_key)
  if (iconKey && org.icon_key) await deleteLogo(c.env, org.icon_key)
  await audit(c, { action: 'organization.logo_updated', organizationId: org.id, subjectType: 'organization', subjectId: org.id })
  return c.json({ logo_url: logoUrl(key) })
})

// ---------- Alcancías ----------
const campaignSchema = (c: AppEnv['Bindings'], org: Row, partial: boolean) => {
  const { min, max } = currencyLimits(c, org.currency)
  const s = z.object({
    title: requiredText(3, 120, 'El título'),
    slug: z.preprocess((v) => (v === '' ? null : v), z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Solo minúsculas, números y guiones.').nullable().optional()),
    description: optionalText(5000),
    goal_amount: z.number().min(0, 'La meta no puede ser negativa.').max(999_999_999_999).nullable().optional(),
    suggested_amounts: z.array(z.number().min(min, `Cada monto tiene que ser de al menos ${moneyText(min, org.currency)}.`).max(max)).max(6).nullable().optional(),
    is_active: z.boolean().optional(),
    ends_at: z.preprocess((v) => (v === '' ? null : v), z.string().refine((d) => !Number.isNaN(Date.parse(d)), 'Fecha inválida.').nullable().optional()),
    sort_order: z.number().int().min(0).max(9999).optional(),
  })
  return partial ? s.partial() : s
}

// Recaudado en la moneda principal, y lo de otras monedas aparte.
const CAMPAIGN_TOTALS = `COALESCE(SUM(CASE WHEN d.currency = o.currency THEN d.amount_cents END), 0) AS raised_cents, COUNT(d.id) AS donors_count,
  (SELECT json_group_array(json_object('c', x.currency, 't', x.total)) FROM (SELECT currency, SUM(amount_cents) AS total FROM donations
    WHERE campaign_id = c.id AND status = 'approved' AND currency != o.currency GROUP BY currency) x) AS other_json`

async function campaignRow(c: { env: AppEnv['Bindings'] }, orgId: number, id: number) {
  return one(
    c.env,
    `SELECT c.*, ${CAMPAIGN_TOTALS}
       FROM campaigns c JOIN organizations o ON o.id = c.organization_id LEFT JOIN donations d ON d.campaign_id = c.id AND d.status = 'approved'
      WHERE c.id = ? AND c.organization_id = ? AND c.deleted_at IS NULL GROUP BY c.id`,
    id, orgId,
  )
}

panelRoutes.get('/organizations/:slug/campaigns', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'alcancias.ver')
  const rows = await all(
    c.env,
    `SELECT c.*, ${CAMPAIGN_TOTALS}
       FROM campaigns c JOIN organizations o ON o.id = c.organization_id LEFT JOIN donations d ON d.campaign_id = c.id AND d.status = 'approved'
      WHERE c.organization_id = ? AND c.deleted_at IS NULL GROUP BY c.id ORDER BY c.sort_order, c.id`,
    org.id,
  )
  return c.json({ data: rows.map(presentCampaign), currency: org.currency, default_suggested: currencyLimits(c.env, org.currency).suggested })
})

async function slugTaken(env: AppEnv['Bindings'], orgId: number, slug: string, exceptId?: number) {
  return !!(await one(env, 'SELECT 1 FROM campaigns WHERE organization_id = ? AND slug = ? AND id != ?', orgId, slug, exceptId ?? 0))
}

panelRoutes.post('/organizations/:slug/campaigns', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'alcancias.crear')
  const data = parse(campaignSchema(c.env, org, false), await body(c.req)) as Row

  let slug: string = data.slug ?? ''
  if (slug && (await slugTaken(c.env, org.id, slug))) invalid('slug', 'Ya hay una alcancía con esa dirección.')
  if (!slug) {
    const root = slugify(data.title).slice(0, 70) || 'alcancia'
    slug = root
    for (let i = 2; await slugTaken(c.env, org.id, slug); i++) slug = `${root}-${i}`
  }

  const ts = now()
  const res = await run(
    c.env,
    `INSERT INTO campaigns (organization_id, title, slug, description, goal_amount_cents, suggested_amounts, is_active, ends_at, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    org.id, data.title, slug, data.description ?? null, data.goal_amount != null ? toCents(data.goal_amount) : null,
    data.suggested_amounts ? JSON.stringify(data.suggested_amounts) : null, data.is_active === false ? 0 : 1,
    data.ends_at ?? null, data.sort_order ?? 0, ts, ts,
  )
  const id = Number(res.meta.last_row_id)
  await audit(c, { action: 'campaign.created', organizationId: org.id, subjectType: 'campaign', subjectId: id, after: { title: data.title, slug } })
  return c.json({ data: presentCampaign((await campaignRow(c, org.id, id))!) }, 201)
})

panelRoutes.put('/organizations/:slug/campaigns/:id', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'alcancias.editar')
  const id = Number(c.req.param('id'))
  const current = Number.isInteger(id) ? await campaignRow(c, org.id, id) : null
  if (!current) fail(404, 'Alcancía no encontrada.') // también si es de otra institución (IDOR)
  const data = parse(campaignSchema(c.env, org, true), await body(c.req)) as Row
  if (data.slug && (await slugTaken(c.env, org.id, data.slug, id))) invalid('slug', 'Ya hay una alcancía con esa dirección.')

  const values: Row = {
    title: data.title,
    slug: data.slug ?? undefined,
    description: data.description,
    goal_amount_cents: data.goal_amount === undefined ? undefined : data.goal_amount === null ? null : toCents(data.goal_amount),
    suggested_amounts: data.suggested_amounts === undefined ? undefined : data.suggested_amounts ? JSON.stringify(data.suggested_amounts) : null,
    is_active: data.is_active === undefined ? undefined : data.is_active ? 1 : 0,
    ends_at: data.ends_at,
    sort_order: data.sort_order,
  }
  const { sql, params } = updateSet(values, ['title', 'slug', 'description', 'goal_amount_cents', 'suggested_amounts', 'is_active', 'ends_at', 'sort_order'])
  if (sql) await run(c.env, `UPDATE campaigns SET ${sql}, updated_at = ? WHERE id = ? AND organization_id = ?`, ...params, now(), id, org.id)
  await audit(c, { action: 'campaign.updated', organizationId: org.id, subjectType: 'campaign', subjectId: id, before: { title: current!.title, is_active: current!.is_active }, after: data })
  return c.json({ data: presentCampaign((await campaignRow(c, org.id, id))!) })
})

panelRoutes.delete('/organizations/:slug/campaigns/:id', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'alcancias.eliminar')
  const id = Number(c.req.param('id'))
  const current = Number.isInteger(id) ? await campaignRow(c, org.id, id) : null
  if (!current) fail(404, 'Alcancía no encontrada.')
  await run(c.env, 'UPDATE campaigns SET deleted_at = ?, updated_at = ? WHERE id = ? AND organization_id = ?', now(), now(), id, org.id)
  await audit(c, { action: 'campaign.deleted', organizationId: org.id, subjectType: 'campaign', subjectId: id, before: { title: current!.title } })
  return c.json({ ok: true })
})

// ---------- Donaciones ----------
const donationFilters = z.object({
  status: z.enum(DONATION_STATUSES).optional(),
  campaign_id: z.coerce.number().int().positive().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  q: z.string().max(100).optional(),
  sort: z.enum(['created_at', 'amount_cents', 'paid_at']).optional(),
  direction: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
})

function donationWhere(orgId: number, f: z.infer<typeof donationFilters>) {
  const where = ['d.organization_id = ?']
  const params: unknown[] = [orgId]
  if (f.status) where.push('d.status = ?'), params.push(f.status)
  if (f.campaign_id) where.push('d.campaign_id = ?'), params.push(f.campaign_id)
  if (f.from) where.push('d.created_at >= ?'), params.push(`${f.from}T00:00:00.000Z`)
  if (f.to) where.push('d.created_at <= ?'), params.push(`${f.to}T23:59:59.999Z`)
  if (f.q) {
    where.push("(d.donor_name LIKE ? ESCAPE '\\' OR d.donor_email LIKE ? ESCAPE '\\')")
    const like = `%${f.q.replace(/[\\%_]/g, (m) => '\\' + m)}%`
    params.push(like, like)
  }
  // Columna y dirección de orden validadas contra una whitelist (zod enum)
  const order = `ORDER BY d.${f.sort ?? 'created_at'} ${f.direction === 'asc' ? 'ASC' : 'DESC'}, d.id DESC`
  return { sql: where.join(' AND '), params, order }
}

panelRoutes.get('/organizations/:slug/donations', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'donaciones.ver')
  const f = parse(donationFilters, c.req.query())
  const { sql, params, order } = donationWhere(org.id, f)
  const perPage = 25
  const page = f.page ?? 1
  const total = (await one<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM donations d WHERE ${sql}`, ...params))!.n
  const rows = await all(
    c.env,
    `SELECT d.*, c.title AS campaign_title FROM donations d LEFT JOIN campaigns c ON c.id = d.campaign_id
      WHERE ${sql} ${order} LIMIT ? OFFSET ?`,
    ...params, perPage, (page - 1) * perPage,
  )
  return c.json({ data: rows.map(presentDonation), meta: { current_page: page, last_page: Math.max(1, Math.ceil(total / perPage)), total } })
})

panelRoutes.get('/organizations/:slug/donations/export', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'donaciones.exportar')
  const f = parse(donationFilters, c.req.query())
  const { sql, params, order } = donationWhere(org.id, f)
  const rows = await all(
    c.env,
    `SELECT d.*, c.title AS campaign_title FROM donations d LEFT JOIN campaigns c ON c.id = d.campaign_id
      WHERE ${sql} ${order} LIMIT 50000`,
    ...params,
  )
  await audit(c, { action: 'donations.exported', organizationId: org.id, subjectType: 'organization', subjectId: org.id, after: { ...f, rows: rows.length } })

  const user = c.get('user')
  const en = apiLang(c.req.raw) === 'en'
  const lines = [
    csvCell(`# ${en ? 'Exported by' : 'Exportado por'} ${user.email} ${en ? 'on' : 'el'} ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`),
    (en
      ? ['Date', 'Box', 'Donor', 'Email', 'Amount', 'Currency', 'Status', 'Message', 'Provider', 'Payment ID']
      : ['Fecha', 'Alcancía', 'Donante', 'Email', 'Monto', 'Moneda', 'Estado', 'Mensaje', 'Medio', 'ID de pago']).join(','),
    ...rows.map((d) =>
      [
        (d.paid_at ?? d.created_at).slice(0, 16).replace('T', ' '),
        d.campaign_title,
        d.is_anonymous ? `${en ? 'Anonymous' : 'Anónimo'} (${d.donor_name ?? ''})` : d.donor_name,
        d.donor_email,
        fromCents(d.amount_cents),
        d.currency,
        d.status,
        d.message,
        d.provider === 'stripe' ? 'Stripe' : 'MercadoPago',
        d.stripe_payment_id ?? d.mp_payment_id,
      ].map(csvCell).join(','),
    ),
  ]
  return new Response('﻿' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=UTF-8',
      'Content-Disposition': `attachment; filename="donaciones-${org.slug}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
})

// ---------- MercadoPago ----------
const requireArgentina = (org: Row) => {
  if (!canUseMercadoPago(org)) fail(422, 'MercadoPago es solo para instituciones de Argentina. Conectá Stripe.')
}

panelRoutes.get('/organizations/:slug/mercadopago', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'mercadopago.gestionar')
  return c.json({
    allowed: canUseMercadoPago(org),
    connected: !!org.mp_access_token_enc,
    connected_at: org.mp_connected_at,
    method: org.mp_refresh_token_enc ? 'oauth' : org.mp_access_token_enc ? 'manual' : null,
    account_id: org.mp_user_id ? `••••${String(org.mp_user_id).slice(-4)}` : null,
    oauth_available: !!c.env.MP_CLIENT_ID,
  })
})

panelRoutes.post('/organizations/:slug/mercadopago/connect-url', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'mercadopago.gestionar')
  requireArgentina(org)
  if (!c.env.MP_CLIENT_ID) fail(422, 'La conexión automática no está configurada. Cargá el Access Token a mano.')
  const state = await makeOAuthState(c.env, org.id, c.get('user').id)
  return c.json({ url: authorizationUrl(c.env, state, oauthRedirectUri(c.env)) })
})

panelRoutes.post('/organizations/:slug/mercadopago/token', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'mercadopago.gestionar')
  requireArgentina(org)
  const tokenRe = /^(APP_USR|TEST)-[A-Za-z0-9-]+$/
  const data = parse(
    z.object({
      access_token: z.string().trim().max(255).regex(tokenRe, 'Ese no parece un Access Token de MercadoPago.'),
      public_key: z.preprocess((v) => (v === '' ? null : v), z.string().trim().max(255).regex(tokenRe, 'Public key inválida.').nullable().optional()),
    }),
    await body(c.req),
  )
  // Verificamos que el token funcione antes de guardarlo
  const me = await verifyToken(c.env, data.access_token)
  if (!me) invalid('access_token', 'MercadoPago no aceptó ese Access Token.')
  await storeCredentials(c.env, org.id, { access_token: data.access_token, public_key: data.public_key ?? null, user_id: me!.id })
  await audit(c, { action: 'mercadopago.connected', organizationId: org.id, subjectType: 'organization', subjectId: org.id, after: { method: 'manual' } })
  return c.json({ ok: true })
})

panelRoutes.delete('/organizations/:slug/mercadopago', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'mercadopago.gestionar')
  await run(
    c.env,
    `UPDATE organizations SET mp_access_token_enc = NULL, mp_refresh_token_enc = NULL, mp_public_key = NULL, mp_user_id = NULL,
       mp_token_expires_at = NULL, mp_connected_at = NULL, updated_at = ? WHERE id = ?`,
    now(), org.id,
  )
  await audit(c, { action: 'mercadopago.disconnected', organizationId: org.id, subjectType: 'organization', subjectId: org.id })
  return c.json({ ok: true })
})

// ---------- Stripe ----------
// Mismo permiso que MercadoPago: son las credenciales de cobro de la institución.
panelRoutes.get('/organizations/:slug/stripe', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'mercadopago.gestionar')
  return c.json({
    connected: !!org.stripe_key_enc,
    connected_at: org.stripe_connected_at,
    livemode: !!org.stripe_livemode,
    currency: org.stripe_currency ?? (org.country === 'AR' ? 'USD' : org.currency),
    currencies: STRIPE_CURRENCIES,
    country: org.country,
    // Stripe no abre cuentas en todos los países: el panel avisa antes de que pierdan tiempo.
    country_supported: !!COUNTRIES[org.country]?.stripe,
  })
})

panelRoutes.post('/organizations/:slug/stripe', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'mercadopago.gestionar')
  const data = parse(
    z.object({
      secret_key: z.string().trim().max(255)
        .refine((k) => !k.startsWith('sk_'), 'Esa clave da acceso total a tu cuenta. Creá una con permisos limitados: empieza con rk_.')
        .refine((k) => /^(sk|rk)_(live|test)_[A-Za-z0-9_]+$/.test(k), 'Esa no parece una clave de Stripe. Tiene que empezar con rk_live_.'),
      currency: z.string().refine((v) => STRIPE_CURRENCIES.includes(v), 'Elegí una moneda de la lista.'),
    }),
    await body(c.req),
  )
  const { livemode } = await connectStripe(c.env, org, data.secret_key, data.currency)
  await audit(c, { action: 'stripe.connected', organizationId: org.id, subjectType: 'organization', subjectId: org.id, after: { currency: data.currency, livemode } })
  return c.json({ ok: true })
})

panelRoutes.delete('/organizations/:slug/stripe', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'mercadopago.gestionar')
  await deleteWebhook(c.env, org)
  await cancelTestDonations(c.env, org.id)
  await run(
    c.env,
    `UPDATE organizations SET stripe_key_enc = NULL, stripe_webhook_id = NULL, stripe_webhook_secret_enc = NULL, stripe_currency = NULL,
       stripe_livemode = NULL, stripe_connected_at = NULL, updated_at = ? WHERE id = ?`,
    now(), org.id,
  )
  await audit(c, { action: 'stripe.disconnected', organizationId: org.id, subjectType: 'organization', subjectId: org.id })
  return c.json({ ok: true })
})

// ---------- Equipo ----------
panelRoutes.get('/organizations/:slug/members', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'equipo.gestionar')
  const rows = await all(
    c.env,
    'SELECT u.id, u.name, u.email, ou.role FROM organization_user ou JOIN users u ON u.id = ou.user_id WHERE ou.organization_id = ? ORDER BY u.name',
    org.id,
  )
  return c.json({ data: rows })
})

panelRoutes.post('/organizations/:slug/members', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'equipo.gestionar')
  const data = parse(z.object({ email: email(), role: z.enum(['admin', 'viewer'], { message: 'Rol inválido.' }) }), await body(c.req))
  const user = await one<{ id: number }>(c.env, 'SELECT id FROM users WHERE email = ?', data.email)
  if (!user) invalid('email', 'Esa persona tiene que crear su cuenta en CharityBox primero.')
  if (await one(c.env, 'SELECT 1 FROM organization_user WHERE organization_id = ? AND user_id = ?', org.id, user!.id)) invalid('email', 'Ya es parte del equipo.')
  await run(c.env, 'INSERT INTO organization_user (organization_id, user_id, role, created_at) VALUES (?, ?, ?, ?)', org.id, user!.id, data.role, now())
  await audit(c, { action: 'member.added', organizationId: org.id, subjectType: 'user', subjectId: user!.id, after: { role: data.role } })
  return c.json({ ok: true }, 201)
})

panelRoutes.delete('/organizations/:slug/members/:userId', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'equipo.gestionar')
  const userId = Number(c.req.param('userId'))
  const m = await one(c.env, 'SELECT role FROM organization_user WHERE organization_id = ? AND user_id = ?', org.id, userId)
  if (!m) fail(404, 'No es parte del equipo.')
  if (m!.role === 'owner') fail(422, 'No se puede quitar al dueño de la institución.')
  await run(c.env, 'DELETE FROM organization_user WHERE organization_id = ? AND user_id = ?', org.id, userId)
  await audit(c, { action: 'member.removed', organizationId: org.id, subjectType: 'user', subjectId: userId, before: { role: m!.role } })
  return c.json({ ok: true })
})

// ---------- Dominio propio (servicio pago) ----------
const domainState = (env: AppEnv['Bindings'], o: Row) => ({
  domain: o.custom_domain,
  status: o.custom_domain_status,
  paid_until: o.custom_domain_paid_until,
  verified: !!o.custom_domain_verified_at,
  live: customDomainIsLive(o),
  cname_target: env.CNAME_TARGET,
  price: Number(env.CUSTOM_DOMAIN_PRICE),
  currency: env.CURRENCY,
  period_months: Number(env.CUSTOM_DOMAIN_MONTHS),
  subdomain: subdomainHost(env, o.slug),
})

const reloadOrg = (c: { env: AppEnv['Bindings'] }, id: number) => one(c.env, 'SELECT * FROM organizations WHERE id = ?', id) as Promise<Row>

panelRoutes.get('/organizations/:slug/custom-domain', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'dominio.gestionar')
  return c.json(domainState(c.env, org))
})

panelRoutes.put('/organizations/:slug/custom-domain', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'dominio.gestionar')
  const raw = parse(z.object({ domain: z.string().max(300) }), await body(c.req))
  const domain = normalizeDomain(raw.domain)
  if (!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) invalid('domain', 'Ese dominio no es válido.')
  const base = c.env.BASE_DOMAIN
  if (domain === base || domain.endsWith(`.${base}`)) invalid('domain', 'Ese dominio pertenece a la plataforma.')
  if (await one(c.env, 'SELECT 1 FROM organizations WHERE custom_domain = ? AND id != ?', domain, org.id)) invalid('domain', 'Ese dominio ya está en uso.')

  if (org.custom_domain !== domain) {
    await deleteCustomHostname(c.env, org.cf_custom_hostname_id)
    const paid = !!org.custom_domain_paid_until && org.custom_domain_paid_until > now()
    const cfId = paid ? await createCustomHostname(c.env, domain) : null
    await run(
      c.env,
      `UPDATE organizations SET custom_domain = ?, custom_domain_verified_at = NULL, custom_domain_status = ?, cf_custom_hostname_id = ?, updated_at = ? WHERE id = ?`,
      domain, paid ? 'pending_dns' : 'pending_payment', cfId, now(), org.id,
    )
    await audit(c, { action: 'custom_domain.requested', organizationId: org.id, subjectType: 'organization', subjectId: org.id, before: { domain: org.custom_domain }, after: { domain } })
  }
  return c.json(domainState(c.env, await reloadOrg(c, org.id)))
})

panelRoutes.post('/organizations/:slug/custom-domain/checkout', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'dominio.gestionar')
  if (!org.custom_domain) fail(422, 'Primero indicá el dominio.')
  const env = c.env
  const ref = uuid()
  const amountCents = toCents(Number(env.CUSTOM_DOMAIN_PRICE))
  const months = Number(env.CUSTOM_DOMAIN_MONTHS)
  const ts = now()
  await run(
    env,
    `INSERT INTO platform_payments (uuid, organization_id, concept, amount_cents, currency, period_months, status, created_at, updated_at)
     VALUES (?, ?, 'custom_domain', ?, ?, ?, 'pending', ?, ?)`,
    ref, org.id, amountCents, env.CURRENCY, months, ts, ts,
  )
  try {
    const pref = await createPreference(env, platformToken(env), {
      title: `Dominio personalizado ${org.custom_domain} (${months} meses) - CharityBox`,
      amount: amountCents / 100,
      currency: env.CURRENCY,
      externalReference: ref,
      notificationUrl: `${appUrl(env)}/api/webhooks/mercadopago/platform`,
      backUrl: `${appUrl(env)}/panel/${org.slug}/dominio`,
      payerEmail: c.get('user').email,
    })
    await run(env, 'UPDATE platform_payments SET mp_preference_id = ? WHERE uuid = ?', pref.id, ref)
    await audit(c, { action: 'custom_domain.checkout', organizationId: org.id, subjectType: 'organization', subjectId: org.id, after: { payment: ref } })
    return c.json({ checkout_url: pref.init_point })
  } catch (e) {
    await run(env, "UPDATE platform_payments SET status = 'cancelled' WHERE uuid = ?", ref)
    throw e
  }
})

panelRoutes.post('/organizations/:slug/custom-domain/verify', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'dominio.gestionar')
  if (!org.custom_domain) fail(422, 'Primero indicá el dominio.')
  const paid = !!org.custom_domain_paid_until && org.custom_domain_paid_until > now()

  let cfId = org.cf_custom_hostname_id
  if (paid && !cfId) {
    cfId = await createCustomHostname(c.env, org.custom_domain)
    if (cfId) await run(c.env, 'UPDATE organizations SET cf_custom_hostname_id = ? WHERE id = ?', cfId, org.id)
  }

  if (await isDomainReady(c.env, org.custom_domain, cfId)) {
    await run(
      c.env,
      'UPDATE organizations SET custom_domain_verified_at = ?, custom_domain_status = ?, updated_at = ? WHERE id = ?',
      now(), paid ? 'active' : 'pending_payment', now(), org.id,
    )
    await audit(c, { action: 'custom_domain.verified', organizationId: org.id, subjectType: 'organization', subjectId: org.id, after: { domain: org.custom_domain } })
  }
  return c.json(domainState(c.env, await reloadOrg(c, org.id)))
})

panelRoutes.delete('/organizations/:slug/custom-domain', async (c) => {
  const { org } = await orgFor(c, c.req.param('slug'), 'dominio.gestionar')
  await deleteCustomHostname(c.env, org.cf_custom_hostname_id)
  await run(
    c.env,
    `UPDATE organizations SET custom_domain = NULL, custom_domain_status = 'none', custom_domain_verified_at = NULL,
       cf_custom_hostname_id = NULL, updated_at = ? WHERE id = ?`,
    now(), org.id,
  )
  await audit(c, { action: 'custom_domain.removed', organizationId: org.id, subjectType: 'organization', subjectId: org.id, before: { domain: org.custom_domain } })
  return c.json(domainState(c.env, await reloadOrg(c, org.id)))
})
