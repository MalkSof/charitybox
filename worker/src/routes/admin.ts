import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { audit } from '../lib/audit'
import { requireAuth, requireSuperadmin } from '../lib/auth'
import { all, one, run } from '../lib/db'
import { fail } from '../lib/errors'
import { publicUrl } from '../lib/tenant'
import { fromCents, now } from '../lib/util'

/** Panel de la plataforma (Malka Digital). Solo superadmins. */
export const adminRoutes = new Hono<AppEnv>()
adminRoutes.use('/admin/*', requireAuth)
adminRoutes.use('/admin/*', async (c, next) => {
  requireSuperadmin(c)
  await next()
})

adminRoutes.get('/admin/organizations', async (c) => {
  const q = (c.req.query('q') ?? '').slice(0, 100)
  const page = Math.max(1, Number(c.req.query('page')) || 1)
  const like = `%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`
  const where = "o.deleted_at IS NULL AND (? = '' OR o.name LIKE ? ESCAPE '\\' OR o.slug LIKE ? ESCAPE '\\')"
  const total = (await one<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM organizations o WHERE ${where}`, q, like, like))!.n
  const rows = await all(
    c.env,
    `SELECT o.*, (SELECT COALESCE(SUM(amount_cents), 0) FROM donations d WHERE d.organization_id = o.id AND d.status = 'approved' AND d.currency = o.currency) AS raised_cents
       FROM organizations o WHERE ${where} ORDER BY o.created_at DESC LIMIT 30 OFFSET ?`,
    q, like, like, (page - 1) * 30,
  )
  const stats = await one(
    c.env,
    `SELECT COUNT(*) AS organizations, COUNT(mp_access_token_enc) AS with_mercadopago, COUNT(stripe_key_enc) AS with_stripe,
            COUNT(CASE WHEN custom_domain_status = 'active' THEN 1 END) AS custom_domains
       FROM organizations WHERE deleted_at IS NULL`,
  )
  return c.json({
    data: rows.map((o) => ({
      slug: o.slug,
      name: o.name,
      is_active: !!o.is_active,
      mercadopago: !!o.mp_access_token_enc,
      stripe: !!o.stripe_key_enc,
      country: o.country,
      currency: o.currency,
      custom_domain: o.custom_domain,
      custom_domain_status: o.custom_domain_status,
      custom_domain_paid_until: o.custom_domain_paid_until?.slice(0, 10) ?? null,
      raised: fromCents(o.raised_cents),
      created_at: o.created_at.slice(0, 10),
      public_url: publicUrl(c.env, o),
    })),
    meta: { total, current_page: page, last_page: Math.max(1, Math.ceil(total / 30)) },
    stats,
  })
})

adminRoutes.post('/admin/organizations/:slug/toggle', async (c) => {
  const org = await one(c.env, 'SELECT id, is_active FROM organizations WHERE slug = ? AND deleted_at IS NULL', c.req.param('slug'))
  if (!org) fail(404, 'Institución no encontrada.')
  const next = org!.is_active ? 0 : 1
  await run(c.env, 'UPDATE organizations SET is_active = ?, updated_at = ? WHERE id = ?', next, now(), org!.id)
  await audit(c, { action: 'admin.organization_toggled', organizationId: org!.id, subjectType: 'organization', subjectId: org!.id, before: { is_active: !!org!.is_active }, after: { is_active: !!next } })
  return c.json({ is_active: !!next })
})
