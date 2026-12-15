// Decide si la SPA corre en el dominio principal (landing + panel) o en el
// subdominio / dominio propio de una institución (alcancía pública).
// En *.workers.dev (todavía sin dominio propio) no hay subdominios: todo cuelga de ese host y las
// alcancías quedan en /i/{slug}.
export const ON_WORKERS_DEV = typeof location !== 'undefined' && location.hostname.endsWith('.workers.dev')
export const SUBDOMAINS = !ON_WORKERS_DEV && import.meta.env.VITE_SUBDOMAINS !== 'false'
export const BASE_DOMAIN = (ON_WORKERS_DEV ? location.hostname : import.meta.env.VITE_BASE_DOMAIN || 'charitybox.com').toLowerCase()

const PLATFORM_HOSTS = new Set([BASE_DOMAIN, `www.${BASE_DOMAIN}`, `app.${BASE_DOMAIN}`, 'localhost', '127.0.0.1'])

export function isPlatformHost(host = location.hostname) {
  host = host.toLowerCase()
  // Capacitor sirve la app desde localhost: es el panel.
  return ON_WORKERS_DEV || PLATFORM_HOSTS.has(host) || host.endsWith('.local') || /^\d+\.\d+\.\d+\.\d+$/.test(host)
}

export function subdomainSlug(host = location.hostname) {
  host = host.toLowerCase()
  if (host.endsWith(`.${BASE_DOMAIN}`)) {
    const slug = host.slice(0, -(BASE_DOMAIN.length + 1))
    if (!slug.includes('.')) return slug
  }
  return null
}

export function publicUrlFor(slug) {
  return SUBDOMAINS ? `https://${slug}.${BASE_DOMAIN}` : `https://${BASE_DOMAIN}/i/${slug}`
}
