import type { Env } from '../env'
import { http } from './http'

/**
 * Dominios propios con Cloudflare for SaaS (custom hostnames): Cloudflare emite y renueva
 * el certificado SSL. Si no hay credenciales configuradas, se verifica el CNAME por DNS-over-HTTPS.
 */
const cfConfigured = (env: Env) => !!env.CF_API_TOKEN && !!env.CF_ZONE_ID

async function cf(env: Env, path: string, init: RequestInit = {}) {
  const res = await http(`https://api.cloudflare.com/client/v4/zones/${env.CF_ZONE_ID}/custom_hostnames${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, 'Content-Type': 'application/json' },
  })
  return (await res.json().catch(() => ({ success: false }))) as { success: boolean; result?: any }
}

export async function createCustomHostname(env: Env, hostname: string): Promise<string | null> {
  if (!cfConfigured(env)) return null
  const r = await cf(env, '', { method: 'POST', body: JSON.stringify({ hostname, ssl: { method: 'http', type: 'dv' } }) })
  if (r.success) return r.result.id as string
  // Si ya existía, lo buscamos
  const found = await cf(env, `?hostname=${encodeURIComponent(hostname)}`)
  return found.success && found.result?.[0]?.id ? (found.result[0].id as string) : null
}

export async function deleteCustomHostname(env: Env, id: string | null) {
  if (!cfConfigured(env) || !id) return
  await cf(env, `/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

/** ¿El dominio ya apunta a la plataforma y tiene SSL activo? */
export async function isDomainReady(env: Env, hostname: string, cfId: string | null): Promise<boolean> {
  if (cfConfigured(env) && cfId) {
    const r = await cf(env, `/${encodeURIComponent(cfId)}`)
    return r.success && r.result?.status === 'active' && r.result?.ssl?.status === 'active'
  }
  return cnamePointsTo(hostname, env.CNAME_TARGET)
}

export async function cnamePointsTo(hostname: string, target: string): Promise<boolean> {
  const res = await http(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=CNAME`, {
    headers: { Accept: 'application/dns-json' },
  })
  if (!res.ok) return false
  const data = (await res.json()) as { Answer?: { type: number; data: string }[] }
  return (data.Answer ?? []).some((a) => a.type === 5 && a.data.replace(/\.$/, '').toLowerCase() === target.toLowerCase())
}
