// Decide si la SPA corre en el dominio principal (landing + panel) o en el
// subdominio / dominio propio de una institución (alcancía pública).
export const BASE_DOMAIN = (import.meta.env.VITE_BASE_DOMAIN || 'charitybox.com').toLowerCase()

const PLATFORM_HOSTS = new Set([BASE_DOMAIN, `www.${BASE_DOMAIN}`, `app.${BASE_DOMAIN}`, 'localhost', '127.0.0.1'])

export function isPlatformHost(host = location.hostname) {
  host = host.toLowerCase()
  // Capacitor sirve la app desde localhost: es el panel.
  return PLATFORM_HOSTS.has(host) || host.endsWith('.local') || /^\d+\.\d+\.\d+\.\d+$/.test(host)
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
  return `https://${slug}.${BASE_DOMAIN}`
}
