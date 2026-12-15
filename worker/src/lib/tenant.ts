import type { Env } from '../env'
import { RESERVED_SLUGS } from '../env'
import { one, type Row } from './db'
import { now } from './util'

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(slug) && !RESERVED_SLUGS.has(slug)
}

export const subdomainHost = (env: Env, slug: string) => `${slug}.${env.BASE_DOMAIN}`

export function customDomainIsLive(org: Row): boolean {
  return !!org.custom_domain && org.custom_domain_status === 'active' && !!org.custom_domain_paid_until && org.custom_domain_paid_until > now()
}

export const subdomainsEnabled = (env: Env) => env.SUBDOMAINS !== 'false'

export function publicUrl(env: Env, org: Row): string {
  if (customDomainIsLive(org)) return `${env.SCHEME}://${org.custom_domain}`
  return subdomainsEnabled(env) ? `${env.SCHEME}://${subdomainHost(env, org.slug)}` : `${env.SCHEME}://${env.BASE_DOMAIN}/i/${org.slug}`
}

/** Institución activa que corresponde a un host (subdominio o dominio propio vigente). */
export async function orgFromHost(env: Env, rawHost: string): Promise<Row | null> {
  const host = rawHost.toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '').trim()
  const base = env.BASE_DOMAIN.toLowerCase()
  if (!host || host === base || host === `www.${base}`) return null

  if (subdomainsEnabled(env) && host.endsWith(`.${base}`)) {
    const slug = host.slice(0, -(base.length + 1))
    if (slug.includes('.') || !isValidSlug(slug)) return null
    return one(env, 'SELECT * FROM organizations WHERE slug = ? AND is_active = 1 AND deleted_at IS NULL', slug)
  }

  const org = await one(env, 'SELECT * FROM organizations WHERE custom_domain = ? AND is_active = 1 AND deleted_at IS NULL', host)
  return org && customDomainIsLive(org) ? org : null
}

export async function uniqueSlugFrom(env: Env, base: string): Promise<string> {
  let root = base.slice(0, 50).replace(/-+$/, '') || 'institucion'
  if (!isValidSlug(root)) root = `inst-${root}`.slice(0, 50).replace(/-+$/, '')
  let slug = root
  for (let i = 2; await one(env, 'SELECT 1 FROM organizations WHERE slug = ?', slug); i++) slug = `${root}-${i}`
  return slug
}
