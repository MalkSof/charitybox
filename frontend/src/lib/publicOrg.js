import { api } from './api'
import { subdomainSlug } from './tenant'

/** Obtiene el slug de la institución según la URL: /i/:slug, subdominio o dominio propio. */
export async function resolveSlug(route) {
  if (route.params.slug) return route.params.slug
  const sub = subdomainSlug()
  if (sub) return sub
  const { slug } = await api(`/public/resolve?host=${encodeURIComponent(location.hostname)}`)
  return slug
}

export function applyOrgColor(color) {
  if (/^#[0-9a-fA-F]{6}$/.test(color || '')) document.documentElement.style.setProperty('--org-color', color)
}
