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
  if (!/^#[0-9a-fA-F]{6}$/.test(color || '')) return
  const root = document.documentElement.style
  const hero = heroShades(color)
  root.setProperty('--org-color', color)
  root.setProperty('--hero-from', hero.from)
  root.setProperty('--hero-to', hero.to)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hero.from)
}

/**
 * Tonos del fondo: mismo matiz que el color de la institución, pero siempre lo bastante oscuro para
 * leer texto blanco encima (aunque elijan amarillo) y sin llegar a negro (aunque elijan azul noche).
 */
export function heroShades(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const l = (max + min) / 2
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  const h = !d ? 0 : 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)
  let light = Math.min(0.5, Math.max(0.29, l))
  while (contrastWithWhite(h, s, light) < 6) light -= 0.01
  return { from: hslToHex(h, s, light), to: hslToHex(h, s, light * 0.5) }
}

function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12
  return [0, 8, 4].map((n) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))
}
const hslToHex = (h, s, l) => '#' + hslToRgb(h, s, l).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')

function contrastWithWhite(h, s, l) {
  const [r, g, b] = hslToRgb(h, s, l).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)
}
