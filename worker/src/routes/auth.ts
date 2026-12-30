import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { isLocal } from '../env'
import { audit, auditStmt } from '../lib/audit'
import { issueToken, permissionsFor, requireAuth } from '../lib/auth'
import { hashPassword, verifyPassword } from '../lib/crypto'
import { all, one, run, stmt } from '../lib/db'
import { invalid } from '../lib/errors'
import { http } from '../lib/http'
import { apiLang } from '../lib/i18n'
import { clientIp, limit } from '../lib/ratelimit'
import { COUNTRIES } from '../lib/money'
import { isValidSlug, publicUrl, uniqueSlugFrom } from '../lib/tenant'
import { now, slugify, uuid } from '../lib/util'
import { body, email, parse, password, requiredText, z } from '../lib/validation'

export const authRoutes = new Hono<AppEnv>()

const DUMMY_HASH = 'pbkdf2_sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='

/** En producción rechaza contraseñas filtradas (Have I Been Pwned, k-anonymity). Si el servicio falla, no bloquea. */
async function isPwned(pw: string): Promise<boolean> {
  try {
    const sha1 = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(pw)))]
      .map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()
    const res = await http(`https://api.pwnedpasswords.com/range/${sha1.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' } })
    if (!res.ok) return false
    const suffix = sha1.slice(5)
    return (await res.text()).split('\n').some((l) => l.startsWith(suffix) && !l.trim().endsWith(':0'))
  } catch {
    return false
  }
}

authRoutes.post('/auth/register', async (c) => {
  await limit(c.env, 'AUTH_LIMITER', clientIp(c))
  const env = c.env
  const data = parse(
    z.object({
      name: requiredText(1, 120, 'El nombre'),
      email: email(),
      password: password(),
      password_confirmation: z.string(),
      organization_name: requiredText(3, 120, 'El nombre de la institución'),
      slug: z.preprocess((v) => (v === '' ? null : v), z.string().trim().toLowerCase().max(63).nullable().optional()),
      locale: z.enum(['es', 'en']).optional(),
      country: z.string().refine((v) => Object.hasOwn(COUNTRIES, v), 'Elegí un país de la lista.').optional().default('AR'),
    }).refine((d) => d.password === d.password_confirmation, { message: 'Las contraseñas no coinciden.', path: ['password'] }),
    await body(c.req),
  )

  if (data.slug && !isValidSlug(data.slug)) {
    invalid('slug', 'El subdominio solo puede tener letras minúsculas, números y guiones, y no puede ser una palabra reservada.')
  }
  if (data.slug && (await one(env, 'SELECT 1 FROM organizations WHERE slug = ?', data.slug))) invalid('slug', 'Ese subdominio ya está en uso.')
  if (await one(env, 'SELECT 1 FROM users WHERE email = ?', data.email)) invalid('email', 'Ya existe una cuenta con ese email.')
  if (!isLocal(env) && (await isPwned(data.password))) invalid('password', 'Esa contraseña apareció en filtraciones de datos. Elegí otra.')

  const locale = data.locale ?? apiLang(c.req.raw)
  const general = locale === 'en'
    ? { title: 'General fund', description: 'Your gift helps sustain everything we do.' }
    : { title: 'Alcancía general', description: 'Tu aporte ayuda a sostener todas nuestras actividades.' }
  const slug = data.slug ?? (await uniqueSlugFrom(env, slugify(data.organization_name)))
  const ts = now()
  const orgUuid = uuid()
  const passwordHash = await hashPassword(data.password)

  // Todo en un batch: D1 lo ejecuta como una transacción.
  await env.DB.batch([
    stmt(env, 'INSERT INTO users (name, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', data.name, data.email, passwordHash, ts, ts),
    stmt(env, 'INSERT INTO organizations (uuid, name, slug, contact_email, locale, country, currency, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      orgUuid, data.organization_name, slug, data.email, locale, data.country, COUNTRIES[data.country].currency, ts, ts),
    stmt(env, `INSERT INTO organization_user (organization_id, user_id, role, created_at)
               VALUES ((SELECT id FROM organizations WHERE uuid = ?), (SELECT id FROM users WHERE email = ?), 'owner', ?)`, orgUuid, data.email, ts),
    stmt(env, `INSERT INTO campaigns (organization_id, title, slug, description, created_at, updated_at)
               VALUES ((SELECT id FROM organizations WHERE uuid = ?), ?, 'general', ?, ?, ?)`,
      orgUuid, general.title, general.description, ts, ts),
  ])

  const user = (await one<{ id: number }>(env, 'SELECT id FROM users WHERE email = ?', data.email))!
  const org = (await one(env, 'SELECT * FROM organizations WHERE uuid = ?', orgUuid))!
  await env.DB.batch([
    auditStmt(env, { action: 'auth.register', userId: user.id, subjectType: 'user', subjectId: user.id, after: { email: data.email } }, c.req.raw),
    auditStmt(env, { action: 'organization.created', userId: user.id, organizationId: org.id, subjectType: 'organization', subjectId: org.id, after: { name: org.name, slug } }, c.req.raw),
  ])

  return c.json({ token: await issueToken(env, user.id, 'web'), organization: { slug, public_url: publicUrl(env, org) } }, 201)
})

authRoutes.post('/auth/login', async (c) => {
  const data = parse(
    z.object({ email: email(), password: z.string().min(1).max(255), device_name: z.string().max(80).optional() }),
    await body(c.req),
  )
  await limit(c.env, 'AUTH_LIMITER', `${data.email}|${clientIp(c)}`)

  const user = await one<{ id: number; password_hash: string }>(c.env, 'SELECT id, password_hash FROM users WHERE email = ?', data.email)
  // Si el usuario no existe igual se calcula un hash, para no revelar por tiempo qué emails existen.
  const ok = await verifyPassword(data.password, user?.password_hash ?? DUMMY_HASH)
  if (!user || !ok) {
    await audit(c, { action: 'auth.login_failed', after: { email: data.email } })
    invalid('email', 'Credenciales inválidas.')
  }

  await run(c.env, 'UPDATE users SET last_login_at = ? WHERE id = ?', now(), user!.id)
  await audit(c, { action: 'auth.login', userId: user!.id, subjectType: 'user', subjectId: user!.id })
  return c.json({ token: await issueToken(c.env, user!.id, data.device_name ?? 'web') })
})

authRoutes.post('/auth/logout', requireAuth, async (c) => {
  await run(c.env, 'DELETE FROM api_tokens WHERE id = ?', c.get('tokenId'))
  await audit(c, { action: 'auth.logout' })
  return c.json({ ok: true })
})

authRoutes.get('/me', requireAuth, async (c) => {
  const user = c.get('user')
  const orgs = await all(
    c.env,
    `SELECT o.*, ou.role FROM organizations o JOIN organization_user ou ON ou.organization_id = o.id
      WHERE ou.user_id = ? AND o.deleted_at IS NULL ORDER BY o.name`,
    user.id,
  )
  return c.json({
    user: { id: user.id, name: user.name, email: user.email, is_superadmin: !!user.is_superadmin },
    organizations: orgs.map((o) => ({ slug: o.slug, name: o.name, role: o.role, can: permissionsFor(o.role), public_url: publicUrl(c.env, o) })),
  })
})
