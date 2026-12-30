import { describe, expect, it } from 'vitest'
import { pageResponse } from '../src/pages'
import { createCampaign, createOrg, env } from './helpers'

const SHELL = `<!doctype html><html lang="es-AR"><head><meta name="theme-color" content="#0f766e" /><!--seo--><title>x</title><!--/seo--></head><body><div id="app"></div></body></html>`
const page = (lang: string, title: string, alternates: object) => ({ lang, view: 'landing', title, description: 'd', body: `<h1>${title}</h1>`, jsonld: [{ '@type': 'WebSite', url: '{origin}/' }], alternates })
const BUILT = {
  pages: {
    '/es': page('es', 'Hola', { es: '/es', en: '/en' }), '/en': page('en', 'Hello', { es: '/es', en: '/en' }),
    '/es/solo': page('es', 'Solo', { es: '/es/solo' }),
  },
  views: { landing: { css: ['/assets/l.css'], js: ['/assets/l.js'] } },
}
const assets = {
  fetch: async (r: Request) => {
    const p = new URL(r.url).pathname
    if (p === '/') return new Response(SHELL, { headers: { ETag: '"1"', 'Content-Security-Policy': "default-src 'self'" } })
    if (p === '/_prerender/pages.json') return Response.json(BUILT)
    return new Response(null, { status: 404 })
  },
} as unknown as Fetcher

const get = async (url: string, headers: Record<string, string> = {}) => {
  const res = await pageResponse(new Request(url, { headers, redirect: 'manual' }), { ...env, ASSETS: assets })
  return { status: res.status, headers: res.headers, text: await res.text() }
}
const canonical = (t: string) => t.match(/rel="canonical" href="([^"]+)"/)?.[1]
const US = { 'cf-ipcountry': 'US' }
const AR = { 'cf-ipcountry': 'AR' }

describe('páginas de la plataforma', () => {
  it('"/" se abre en el idioma del visitante y no se comparte en caché', async () => {
    const us = await get('https://charitybox.com/', US)
    expect(us.text).toContain('<html lang="en-US" data-lang="en">')
    expect(us.text).toContain('<h1>Hello</h1>')
    expect(us.headers.get('cache-control')).toBe('private, no-cache')
    expect(us.headers.get('etag')).toBeNull()
    expect(us.headers.get('content-security-policy')).toBe("default-src 'self'")
    expect((await get('https://charitybox.com/', AR)).text).toContain('<h1>Hola</h1>')
  })

  it('/es y /en son fijas, y se declaran como versiones de la misma página', async () => {
    const r = await get('https://charitybox.com/es', US)
    expect(r.text).toContain('<h1>Hola</h1>')
    expect(canonical(r.text)).toBe('https://charitybox.com/es')
    expect(r.text).toContain('hreflang="en" href="https://charitybox.com/en"')
    expect(r.text).toContain('hreflang="x-default" href="https://charitybox.com/en"')
    expect(r.text).toContain('"url":"https://charitybox.com/"')
    expect((await get('https://charitybox.com/es/solo')).text).not.toContain('hreflang')
  })

  it('unifica direcciones y nunca redirige a otro sitio', async () => {
    expect((await get('https://www.charitybox.com/es/')).headers.get('location')).toBe('https://charitybox.com/es')
    expect((await get('https://charitybox.com/es/')).headers.get('location')).toBe('https://charitybox.com/es')
    expect((await get('https://x.workers.dev/i/anoji/a/becas')).headers.get('location')).toBe('https://anoji.charitybox.com/a/becas')
    expect((await get('https://charitybox.com//otro.com/')).headers.get('location')).toBe('https://charitybox.com/otro.com')
  })

  it('el panel no se indexa y lo que no existe devuelve 404', async () => {
    expect((await get('https://charitybox.com/panel/x/equipo')).text).toContain('content="noindex"')
    expect((await get('https://charitybox.com/cualquiera')).status).toBe(404)
    expect((await get('https://charitybox.com/assets/viejo.js')).status).toBe(404)
    expect((await get('https://charitybox.com/_prerender/pages.json')).status).toBe(404)
  })
})

describe('alcancía de una institución', () => {
  const live = { mp_access_token_enc: 'x' }

  it('manda título, vista previa, datos y versiones por idioma', async () => {
    const org = await createOrg({ slug: 'anoji', custom: { ...live, name: 'Anoji', description: 'Ayudamos a familias.', primary_color: '#263b49' } })
    await createCampaign(org.id, 'Becas')
    const r = await get('https://anoji.charitybox.com/', US)
    expect(r.text).toContain('<title>Donate to Anoji | Online donation box</title>')
    expect(r.text).toContain('Ayudamos a familias.')
    expect(r.text).toContain('--org-color:#263b49')
    expect(r.text).toContain('id="org-data"')
    // Google entra desde Estados Unidos: la versión principal es igual la del idioma de la institución
    expect(canonical(r.text)).toBe('https://anoji.charitybox.com/es')
    expect(canonical((await get('https://anoji.charitybox.com/en', AR)).text)).toBe('https://anoji.charitybox.com/en')
    // La vista previa en la plataforma no compite con la dirección propia
    expect(canonical((await get('https://charitybox.com/i/anoji')).text)).toBe('https://anoji.charitybox.com/es')
  })

  it('escapa los textos de la institución', async () => {
    await createOrg({ slug: 'mala', custom: { ...live, name: '</script><script>alert(1)</script>$&"', description: '<img src=x onerror=alert(1)>' } })
    const r = await get('https://mala.charitybox.com/')
    expect(r.text).not.toContain('<script>alert')
    expect(r.text).not.toContain('<img src=x')
    expect(r.text.match(/<\/script>/g)).toHaveLength(2)
  })

  it('no indexa las que todavía no cobran, ni direcciones que no existen', async () => {
    await createOrg({ slug: 'nueva' })
    const r = await get('https://nueva.charitybox.com/')
    expect(r.status).toBe(200)
    expect(r.text).toContain('content="noindex"')
    expect((await get('https://noexiste.charitybox.com/')).status).toBe(404)
    expect((await get('https://nueva.charitybox.com/a/no-hay')).status).toBe(404)
    expect((await get('https://nueva.charitybox.com/otra')).status).toBe(404)
  })

  it('el mapa del sitio incluye las que cobran, en los dos idiomas', async () => {
    await createOrg({ slug: 'anoji', custom: live })
    await createOrg({ slug: 'nueva' })
    await createOrg({ slug: 'demo', custom: live })
    const r = await get('https://charitybox.com/sitemap.xml')
    expect(r.headers.get('content-type')).toContain('application/xml')
    expect(r.text).toContain('<loc>https://anoji.charitybox.com/es</loc>')
    expect(r.text).toContain('<loc>https://anoji.charitybox.com/en</loc>')
    expect(r.text).toContain('<loc>https://charitybox.com/es/solo</loc>')
    expect(r.text).not.toMatch(/nueva|demo/)
    expect((await get('https://anoji.charitybox.com/robots.txt')).text).toContain('Sitemap: https://charitybox.com/sitemap.xml')
  })
})
