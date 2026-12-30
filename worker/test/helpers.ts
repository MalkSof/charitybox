import { getPlatformProxy } from 'wrangler'
import { afterAll, beforeEach } from 'vitest'
import type { Env } from '../src/env'
import { app } from '../src/index'
import { hashPassword } from '../src/lib/crypto'
import { setFetcher } from '../src/lib/http'

const proxy = await getPlatformProxy<Env>({ persist: { path: '.wrangler/test-state/v3' } })

export const env: Env = {
  ...proxy.env,
  AUTH_LIMITER: undefined,
  DONATION_LIMITER: undefined,
  PUBLIC_LIMITER: undefined,
  ENVIRONMENT: 'test',
  APP_URL: undefined,
  SUBDOMAINS: undefined,
  SCHEME: 'https',
  BASE_DOMAIN: 'charitybox.com',
  CNAME_TARGET: 'domains.charitybox.com',
  ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  MP_WEBHOOK_SECRET: undefined,
  MP_PLATFORM_ACCESS_TOKEN: undefined,
  CF_API_TOKEN: undefined,
  CF_ZONE_ID: '',
  STRIPE_API_URL: 'https://api.stripe.com',
  MP_CLIENT_SECRET: undefined,
}

afterAll(() => proxy.dispose())

beforeEach(async () => {
  setFetcher(() => Promise.reject(new Error('fetch externo no simulado en el test')))
  // audit_logs es append-only (la base no permite borrarlo): se deja.
  await env.DB.batch(
    ['logos', 'api_tokens', 'donations', 'platform_payments', 'campaigns', 'organization_user', 'organizations', 'users'].map((t) =>
      env.DB.prepare(`DELETE FROM ${t}`),
    ),
  )
})

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext

export async function call(method: string, path: string, opts: { body?: unknown; token?: string; headers?: Record<string, string>; raw?: BodyInit; origin?: string } = {}) {
  const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers }
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`
  let body: BodyInit | undefined = opts.raw
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }
  const res = await app.fetch(new Request(`${opts.origin ?? 'https://charitybox.com'}/api${path}`, { method, headers, body }), env, ctx)
  const text = await res.text()
  let json: any = null
  try {
    json = JSON.parse(text)
  } catch {
    /* no es JSON */
  }
  return { status: res.status, json, text, headers: res.headers }
}

let seq = 0
const ts = () => new Date().toISOString()

export async function createUser(opts: { email?: string; password?: string; superadmin?: boolean } = {}) {
  const email = opts.email ?? `user${++seq}@example.com`
  const hash = await hashPassword(opts.password ?? 'Clave-Segura-2026')
  const r = await env.DB.prepare('INSERT INTO users (name, email, password_hash, is_superadmin, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(`Usuario ${seq}`, email, hash, opts.superadmin ? 1 : 0, ts(), ts()).run()
  return { id: Number(r.meta.last_row_id), email }
}

export async function login(email: string, password = 'Clave-Segura-2026') {
  const r = await call('POST', '/auth/login', { body: { email, password } })
  return r.json.token as string
}

export async function createOrg(opts: { slug?: string; mpToken?: string; custom?: Record<string, unknown> } = {}) {
  const slug = opts.slug ?? `org-${++seq}`
  const uuid = crypto.randomUUID()
  await env.DB.prepare('INSERT INTO organizations (uuid, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(uuid, `Org ${slug}`, slug, ts(), ts()).run()
  const org = (await env.DB.prepare('SELECT * FROM organizations WHERE uuid = ?').bind(uuid).first())!
  if (opts.mpToken) {
    const { encrypt } = await import('../src/lib/crypto')
    await env.DB.prepare('UPDATE organizations SET mp_access_token_enc = ? WHERE id = ?').bind(await encrypt(opts.mpToken, env.ENCRYPTION_KEY), org.id).run()
  }
  if (opts.custom) {
    for (const [k, v] of Object.entries(opts.custom)) await env.DB.prepare(`UPDATE organizations SET ${k} = ? WHERE id = ?`).bind(v, org.id).run()
  }
  return (await env.DB.prepare('SELECT * FROM organizations WHERE id = ?').bind(org.id).first()) as Record<string, any>
}

export async function addMember(orgId: number, userId: number, role: string) {
  await env.DB.prepare('INSERT INTO organization_user (organization_id, user_id, role, created_at) VALUES (?, ?, ?, ?)').bind(orgId, userId, role, ts()).run()
}

/** Crea un usuario con rol en una institución y devuelve su token. */
export async function memberToken(orgId: number, role: string) {
  const u = await createUser()
  await addMember(orgId, u.id, role)
  return { token: await login(u.email), user: u }
}

export async function createCampaign(orgId: number, title = 'Becas') {
  const r = await env.DB.prepare('INSERT INTO campaigns (organization_id, title, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .bind(orgId, title, `c-${++seq}`, ts(), ts()).run()
  return Number(r.meta.last_row_id)
}

export async function createDonation(orgId: number, opts: { amountCents?: number; status?: string; name?: string; email?: string; campaignId?: number } = {}) {
  const uuid = crypto.randomUUID()
  await env.DB.prepare(
    `INSERT INTO donations (uuid, organization_id, campaign_id, amount_cents, donor_name, donor_email, status, paid_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(uuid, orgId, opts.campaignId ?? null, opts.amountCents ?? 250000, opts.name ?? null, opts.email ?? null, opts.status ?? 'pending',
    opts.status === 'approved' ? ts() : null, ts(), ts()).run()
  return uuid
}

export async function auditCount(action: string) {
  return (await env.DB.prepare('SELECT COUNT(*) AS n FROM audit_logs WHERE action = ?').bind(action).first<{ n: number }>())!.n
}

type Mock = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined
/** Simula servicios externos. Devuelve la lista de requests hechas. */
export function mockFetch(handler: Mock) {
  const calls: { url: string; init?: RequestInit; body?: any }[] = []
  setFetcher(async (url, init) => {
    let parsed: any
    try {
      parsed = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : init?.body
    } catch {
      parsed = init?.body
    }
    calls.push({ url, init, body: parsed })
    const r = await handler(url, init)
    if (!r) throw new Error(`fetch no simulado: ${url}`)
    return r
  })
  return calls
}

export const jsonResponse = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
