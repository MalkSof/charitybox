import { api } from './api'

/** Países para elegir, con su nombre y ordenados; Argentina primero y "Otro país" al final. */
export async function loadCountries() {
  const { countries, visitor_country: visitor } = await api('/config')
  const names = new Intl.DisplayNames(['es'], { type: 'region' })
  const list = countries.map((c) => ({ ...c, name: c.code === 'ZZ' ? 'Otro país' : names.of(c.code) }))
  const rank = (c) => (c.code === 'AR' ? 0 : c.code === 'ZZ' ? 2 : 1)
  list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'es'))
  return { list, visitor: list.some((c) => c.code === visitor) ? visitor : null }
}
