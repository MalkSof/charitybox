// Idioma de la interfaz: español o inglés. Lo decide el Worker (worker/src/lib/i18n.ts) según la dirección,
// lo que la persona eligió antes o el país desde el que entra, y lo deja escrito en <html data-lang>.
// Los textos van con los dos idiomas juntos: t('Donar', 'Donate'). Cambiar de idioma recarga la página,
// por eso alcanza con constantes.
const COOKIE = 'cb_lang'
const hasDom = typeof document !== 'undefined'

const fromPath = () => location.pathname.match(/^\/(es|en)(\/|$)/)?.[1] ?? { '/registro': 'es', '/ingresar': 'es', '/signup': 'en', '/login': 'en' }[location.pathname]
const fromCookie = () => document.cookie.match(/(?:^|; )cb_lang=(es|en)/)?.[1]

function detect() {
  if (!hasDom) return globalThis.__CB_LANG__ || 'es' // páginas que se generan en el build
  const decided = document.documentElement.dataset.lang
  if (decided === 'es' || decided === 'en') return decided
  // Sin Worker (vite dev, app móvil): se usa el idioma del dispositivo.
  return fromPath() || fromCookie() || (/^(es|pt)/i.test(navigator.language) ? 'es' : 'en')
}

export const lang = detect()
export const t = (es, en) => (lang === 'en' ? en : es)
export const locale = t('es-AR', 'en-US')

/** Direcciones de la plataforma que cambian con el idioma. */
export const HOME = t('/es', '/en')
export const SIGNUP = t('/registro', '/signup')
export const LOGIN = t('/ingresar', '/login')

function remember(value, seconds) {
  const base = import.meta.env.VITE_BASE_DOMAIN || 'charitybox.app'
  // Vale también para las alcancías, que están en subdominios.
  const domain = location.hostname === base || location.hostname.endsWith(`.${base}`) ? `; domain=.${base}` : ''
  document.cookie = `${COOKIE}=${value}; path=/; samesite=lax${seconds ? `; max-age=${seconds}` : ''}${location.protocol === 'https:' ? '; secure' : ''}${domain}`
}

/** La persona eligió el idioma: se recuerda por un año. */
export const rememberLang = (value) => remember(value, 31536000)

if (hasDom) {
  document.documentElement.lang = locale
  // Entró por una dirección con idioma: el resto de la visita sigue igual (se olvida al cerrar el navegador).
  if (!fromCookie() && fromPath()) remember(lang)
}
