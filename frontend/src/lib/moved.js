// La plataforma se mudó de *.workers.dev a su dominio. Los links viejos siguen andando:
// /i/{slug}/... pasa a {slug}.charitybox.app/... y todo lo demás a charitybox.app.
const DOMAIN = (import.meta.env.VITE_BASE_DOMAIN || 'charitybox.app').toLowerCase()

export function movedUrl(loc = location) {
  if (!loc.hostname.endsWith('.workers.dev')) return null
  const m = loc.pathname.match(/^\/i\/([a-z0-9-]+)(\/.*)?$/i)
  if (m) return `https://${m[1].toLowerCase()}.${DOMAIN}${m[2] || '/'}${loc.search}${loc.hash}`
  return `https://${DOMAIN}${loc.pathname}${loc.search}${loc.hash}`
}
