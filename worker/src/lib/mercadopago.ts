import type { Env } from '../env'
import { decrypt, encrypt, hmacSha256Hex, timingSafeEqual } from './crypto'
import { run, type Row } from './db'
import { fail } from './errors'
import { http } from './http'
import { now } from './util'

export interface PreferenceInput {
  title: string
  amount: number
  currency: string
  externalReference: string
  notificationUrl: string
  backUrl: string
  payerEmail?: string | null
  payerName?: string | null
}

async function mpFetch(env: Env, token: string, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  headers.set('Accept', 'application/json')
  headers.set('User-Agent', 'CharityBox/1.0')
  if (init.body) headers.set('Content-Type', 'application/json')
  return http(`${env.MP_API_URL}${path}`, { ...init, headers })
}

export async function orgAccessToken(env: Env, org: Row): Promise<string> {
  if (!org.mp_access_token_enc) fail(422, 'Esta institución todavía no recibe donaciones online.')
  return decrypt(org.mp_access_token_enc, env.ENCRYPTION_KEY)
}

export function platformToken(env: Env): string {
  if (!env.MP_PLATFORM_ACCESS_TOKEN) fail(503, 'El cobro de la plataforma no está configurado.')
  return env.MP_PLATFORM_ACCESS_TOKEN!
}

/**
 * Por qué MercadoPago rechazó un pedido, para el log: sus códigos y un mensaje corto. La respuesta de
 * error no trae credenciales; los emails se tapan por si repite un dato del donante.
 */
async function rejectionReason(res: Response): Promise<string> {
  const text = await res.text().catch(() => '')
  let body: Row | null = null
  try {
    body = JSON.parse(text)
  } catch {
    return `sin JSON (${res.headers.get('Content-Type') ?? 'sin tipo'})`
  }
  const causes = Array.isArray(body?.cause) ? body.cause.map((c: Row) => c?.code).filter(Boolean).join(',') : ''
  const message = String(body?.message ?? '').replace(/\S+@\S+/g, '[email]').slice(0, 160)
  return [body?.code ?? body?.error, body?.blocked_by, causes, message].filter(Boolean).join(' | ')
}

/** Crea una preferencia de Checkout Pro. */
export async function createPreference(env: Env, token: string, p: PreferenceInput): Promise<{ id: string; init_point: string }> {
  const payload: Record<string, unknown> = {
    items: [{ title: p.title.slice(0, 250), quantity: 1, unit_price: p.amount, currency_id: p.currency }],
    external_reference: p.externalReference,
    notification_url: p.notificationUrl,
    back_urls: { success: p.backUrl, pending: p.backUrl, failure: p.backUrl },
    auto_return: 'approved',
    statement_descriptor: 'CHARITYBOX',
  }
  if (p.payerEmail) payload.payer = { email: p.payerEmail, ...(p.payerName ? { name: p.payerName } : {}) }

  const res = await mpFetch(env, token, '/checkout/preferences', {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: { 'X-Idempotency-Key': p.externalReference },
  })
  if (!res.ok) {
    console.error('MercadoPago preference error', res.status, await rejectionReason(res))
    // 401/403: MercadoPago no deja cobrar con esa cuenta o credencial. Reintentar no lo arregla.
    if (res.status === 401 || res.status === 403) fail(422, 'Esta institución todavía no puede recibir pagos por MercadoPago. Avisale para que revise su cuenta.')
    fail(502, 'No se pudo iniciar el pago con MercadoPago.')
  }
  const data = (await res.json()) as { id: string; init_point: string }
  return { id: data.id, init_point: data.init_point }
}

/** Consulta un pago. Es la única fuente de verdad: nunca se confía en el cuerpo de un webhook. */
export async function getPayment(env: Env, token: string, paymentId: string): Promise<Row | null> {
  if (!/^\d+$/.test(paymentId)) return null
  const res = await mpFetch(env, token, `/v1/payments/${paymentId}`)
  return res.ok ? ((await res.json()) as Row) : null
}

/** Busca el último pago de una referencia externa (para conciliar si se perdió un webhook). */
export async function findPaymentByReference(env: Env, token: string, ref: string): Promise<Row | null> {
  const res = await mpFetch(env, token, `/v1/payments/search?sort=date_created&criteria=desc&external_reference=${encodeURIComponent(ref)}`)
  if (!res.ok) return null
  const data = (await res.json()) as { results?: Row[] }
  return data.results?.[0] ?? null
}

export async function verifyToken(env: Env, token: string): Promise<Row | null> {
  const res = await mpFetch(env, token, '/users/me')
  return res.ok ? ((await res.json()) as Row) : null
}

export function authorizationUrl(env: Env, state: string, redirectUri: string): string {
  const q = new URLSearchParams({ client_id: env.MP_CLIENT_ID, response_type: 'code', platform_id: 'mp', state, redirect_uri: redirectUri })
  return `${env.MP_AUTH_URL}?${q}`
}

async function oauthToken(env: Env, params: Record<string, string>): Promise<Row | null> {
  const res = await http(`${env.MP_API_URL}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ client_id: env.MP_CLIENT_ID, client_secret: env.MP_CLIENT_SECRET ?? '', ...params }),
  })
  if (!res.ok) return null
  const data = (await res.json()) as Row
  return data.access_token ? data : null
}

export const exchangeCode = (env: Env, code: string, redirectUri: string) =>
  oauthToken(env, { grant_type: 'authorization_code', code, redirect_uri: redirectUri })

export const refreshCredentials = (env: Env, refreshToken: string) => oauthToken(env, { grant_type: 'refresh_token', refresh_token: refreshToken })

export async function storeCredentials(env: Env, orgId: number, cred: Row) {
  await run(
    env,
    `UPDATE organizations SET mp_access_token_enc = ?, mp_refresh_token_enc = ?, mp_public_key = ?, mp_user_id = ?,
       mp_token_expires_at = ?, mp_connected_at = ?, updated_at = ? WHERE id = ?`,
    await encrypt(cred.access_token, env.ENCRYPTION_KEY),
    cred.refresh_token ? await encrypt(cred.refresh_token, env.ENCRYPTION_KEY) : null,
    cred.public_key ?? null,
    cred.user_id != null ? String(cred.user_id) : null,
    cred.expires_in ? new Date(Date.now() + Number(cred.expires_in) * 1000).toISOString() : null,
    now(), now(), orgId,
  )
}

/**
 * Valida la firma x-signature de MercadoPago. Sin secreto configurado devuelve true
 * (igual el pago se re-consulta a la API con el token de la institución).
 */
export async function validSignature(env: Env, signature: string | undefined, requestId: string | undefined, dataId: string): Promise<boolean> {
  if (!env.MP_WEBHOOK_SECRET) return true
  if (!signature) return false
  const parts = Object.fromEntries(signature.split(',').map((p) => p.trim().split('=', 2) as [string, string]))
  if (!parts.ts || !parts.v1) return false
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId
  let manifest = `id:${id};`
  if (requestId) manifest += `request-id:${requestId};`
  manifest += `ts:${parts.ts};`
  return timingSafeEqual(await hmacSha256Hex(manifest, env.MP_WEBHOOK_SECRET), parts.v1)
}
