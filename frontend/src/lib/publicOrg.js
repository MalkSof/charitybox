import { api } from './api'
import { heroShades } from './color'
import { subdomainSlug } from './tenant'

/**
 * El Worker manda los datos de la alcancía dentro del HTML: la primera pantalla se dibuja sin esperar a la
 * API. Se usan una sola vez; después siempre se consulta.
 */
export function initialOrg(route) {
  const el = document.getElementById('org-data')
  if (!el) return null
  el.remove()
  try {
    const data = JSON.parse(el.textContent)
    return !route.params.slug || route.params.slug === data.organization.slug ? data : null
  } catch {
    return null
  }
}

/** Obtiene el slug de la institución según la URL: /i/:slug, subdominio o dominio propio. */
export async function resolveSlug(route) {
  if (route.params.slug) return route.params.slug
  const sub = subdomainSlug()
  if (sub) return sub
  const { slug } = await api(`/public/resolve?host=${encodeURIComponent(location.hostname)}`)
  return slug
}

export function applyOrgColor(color) {
  if (!/^#[0-9a-fA-F]{6}$/.test(color || '')) return
  const root = document.documentElement.style
  const hero = heroShades(color)
  root.setProperty('--org-color', color)
  root.setProperty('--hero-from', hero.from)
  root.setProperty('--hero-to', hero.to)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hero.from)
}
