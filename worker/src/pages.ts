import { heroShades } from '../../frontend/src/lib/color.js'
import type { Env } from './env'
import { appUrl } from './env'
import { all, one, type Row } from './lib/db'
import { isLang, visitorLang, type Lang } from './lib/i18n'
import { customDomainIsLive, orgFromHost, publicUrl, subdomainsEnabled } from './lib/tenant'
import { publicOrganization } from './routes/public'

/**
 * HTML de todas las páginas. La aplicación es la misma de siempre (Vue), pero el HTML sale con el idioma ya
 * decidido, el título, la descripción, la vista previa para compartir y el contenido, así lo leen los buscadores
 * y WhatsApp, que no ejecutan la aplicación.
 *
 * Idiomas: /es y /en son fijas y son las que se indexan. "/" muestra el que corresponde a cada visitante y se
 * declara como copia de una de ellas (canonical), así Google, que entra desde Estados Unidos, encuentra las dos.
 */

interface Prerendered {
  lang: Lang
  view: string
  title: string
  description: string
  body: string
  jsonld: object[]
  alternates: Partial<Record<Lang, string>>
}
interface Built {
  pages: Record<string, Prerendered>
  views: Record<string, { css: string[]; js: string[] }>
}

interface Page {
  lang: Lang
  title: string
  description?: string
  /** Dirección principal de esta página. Sin canonical no se indexa. */
  canonical?: string
  alternates?: Partial<Record<Lang, string>>
  image?: { url: string; large: boolean }
  siteName?: string
  jsonld?: object[]
  body?: string
  prerendered?: boolean
  view?: string
  org?: { color: string; data: unknown }
  status?: number
}

/** Sin dominio configurado se usa el host de workers.dev con el que llega el pedido. */
export function withBaseDomain(env: Env, host: string): boolean {
  if (env.BASE_DOMAIN) return true
  host = host.toLowerCase()
  if (!host.endsWith('.workers.dev')) return false
  env.BASE_DOMAIN = host
  env.SUBDOMAINS = 'false'
  return true
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)
/** JSON dentro de un <script>: sin "<" no hay forma de cerrar la etiqueta desde los datos. */
const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
const clip = (s: string, max: number) => {
  const text = s.replace(/\s+/g, ' ').trim()
  return text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`
}

const asset = (env: Env, req: Request, path: string) => env.ASSETS!.fetch(new Request(new URL(path, req.url)))

let built: Built | null = null
/** Las páginas dibujadas en el build. Quedan en memoria mientras viva el Worker (el dato, no la promesa: un pedido no puede esperar la de otro). */
async function loadBuilt(env: Env, req: Request): Promise<Built> {
  if (built) return built
  const res = await asset(env, req, '/_prerender/pages.json')
  if (!res.ok) {
    console.error('Falta _prerender/pages.json: hay que compilar el frontend con npm run build')
    return { pages: {}, views: {} }
  }
  return (built = (await res.json()) as Built)
}

export async function pageResponse(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url)
  if (!withBaseDomain(env, url.hostname)) return new Response('Falta configurar BASE_DOMAIN.', { status: 503 })
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })

  const host = url.hostname.toLowerCase()
  const base = env.BASE_DOMAIN.toLowerCase()
  const moved = movedTo(url, env, host, base)
  if (moved) return Response.redirect(moved, 301)

  const platform = [base, `app.${base}`, 'localhost', '127.0.0.1'].includes(host)
  const org = platform ? null : await orgFromHost(env, host)
  const home = platform ? appUrl(env) : org ? publicUrl(env, org) : appUrl(env)

  if (url.pathname === '/robots.txt') return text(robots(env, platform || !!org))
  if (url.pathname === '/sitemap.xml') return platform ? sitemap(env, (await loadBuilt(env, req)).pages) : notFoundFile()
  // Cualquier otro archivo (ej. un .js de una versión anterior): el que haya, o 404. Nunca el HTML de la aplicación.
  if (url.pathname.startsWith('/_prerender') || url.pathname.startsWith('/.')) return notFoundFile()
  if (/\.[a-z0-9]{2,5}$/i.test(url.pathname)) return env.ASSETS!.fetch(req)

  const page = platform ? await platformPage(req, env, url) : org ? await orgPage(req, env, org, url.pathname, home) : missing(req)
  return html(req, env, page)
}

/** Una sola dirección por página: sin www, sin barra final y en el dominio propio de la plataforma. */
function movedTo(url: URL, env: Env, host: string, base: string): string | null {
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') || '/' : url.pathname
  if (host.endsWith('.workers.dev') && host !== base) {
    const m = path.match(/^\/i\/([a-z0-9-]+)(\/.*)?$/i)
    if (m && subdomainsEnabled(env)) return `${env.SCHEME}://${m[1].toLowerCase()}.${base}${m[2] || '/'}${url.search}`
    return `${env.SCHEME}://${base}${path}${url.search}`
  }
  if (host === `www.${base}`) return `${env.SCHEME}://${base}${path}${url.search}`
  // Contra "//otro.sitio/": el destino siempre es este mismo host.
  if (path !== url.pathname) return `${url.origin}/${path.replace(/^\/+/, '')}${url.search}`
  return null
}

const missing = (req: Request): Page => {
  const lang = visitorLang(req)
  return { lang, title: lang === 'en' ? 'Page not found | CharityBox' : 'Página no encontrada | CharityBox', status: 404 }
}

// ---------- Plataforma ----------
async function platformPage(req: Request, env: Env, url: URL): Promise<Page> {
  const path = url.pathname
  const { pages } = await loadBuilt(env, req)
  const origin = appUrl(env)

  const found = pages[path === '/' ? `/${visitorLang(req)}` : path]
  if (found) {
    const own = found.alternates[found.lang]!
    return {
      lang: found.lang,
      title: found.title,
      description: found.description,
      canonical: origin + own,
      alternates: Object.fromEntries(Object.entries(found.alternates).map(([l, p]) => [l, origin + p])),
      image: { url: `${origin}/og-${found.lang}.jpg`, large: true },
      jsonld: JSON.parse(JSON.stringify(found.jsonld).replaceAll('{origin}', origin)),
      body: found.body,
      prerendered: !!found.body,
      view: found.view,
    }
  }

  const box = path.match(/^\/i\/([a-z0-9-]+)(\/.*)?$/i)
  if (box) {
    const org = await one(env, 'SELECT * FROM organizations WHERE slug = ? AND is_active = 1 AND deleted_at IS NULL', box[1].toLowerCase())
    return org ? orgPage(req, env, org, box[2] || '/', publicUrl(env, org)) : missing(req)
  }

  // Ingreso y panel: no se indexan.
  const login = path === '/ingresar' ? 'es' : path === '/login' ? 'en' : null
  const lang = login ?? visitorLang(req)
  if (login) return { lang, title: lang === 'en' ? 'Sign in | CharityBox' : 'Ingresar | CharityBox' }
  if (/^\/(panel|admin)(\/|$)/.test(path)) return { lang, title: lang === 'en' ? 'Dashboard | CharityBox' : 'Panel | CharityBox' }
  return missing(req)
}

// ---------- Alcancía de una institución ----------
async function orgPage(req: Request, env: Env, org: Row, path: string, home: string): Promise<Page> {
  const m = (path === '/' ? '' : path).match(/^(?:\/(es|en))?(?:\/a\/([a-z0-9-]+))?$/)
  const lang: Lang = isLang(m?.[1]) ? (m![1] as Lang) : visitorLang(req)
  const tr = (es: string, en: string) => (lang === 'en' ? en : es)
  if (path === '/gracias') return { lang, title: `${tr('Gracias', 'Thank you')} | ${org.name}`, org: { color: org.primary_color, data: null } }
  if (!m) return missing(req)

  const data = await publicOrganization(env, org)
  const campaign = m[2] ? data.campaigns.find((c) => c.slug === m[2]) : undefined
  if (m[2] && !campaign) return missing(req)

  const name = String(org.name)
  const about = campaign?.description || org.description || data.campaigns[0]?.description
  const title = campaign ? `${campaign.title} | ${name}` : tr(`Doná a ${name} | Alcancía digital`, `Donate to ${name} | Online donation box`)
  const description = clip(
    `${about ? `${about} ` : ''}${tr(`Hacé tu donación online a ${name}, en un minuto y desde el celular.`, `Give online to ${name} in under a minute, from your phone.`)}`, 160)

  // Con subdominio o dominio propio cada idioma tiene su dirección. "/" es copia del idioma de la institución.
  const sub = campaign ? `/a/${campaign.slug}` : ''
  const hosted = subdomainsEnabled(env) || customDomainIsLive(org)
  const at = (l: string) => (hosted ? `${home}/${l}${sub}` : home + sub)
  const main: Lang = org.locale === 'en' ? 'en' : 'es'
  // Sin medio de cobro (o con Stripe en modo de prueba), o si es la de muestra, todavía no hay nada para ofrecer en un buscador.
  const listed = data.organization.payment_methods.some((m) => !m.test) && org.slug !== 'demo'

  const logo = org.icon_key ?? org.logo_key
  const image = logo ? { url: `${home.replace(/\/i\/.*$/, '')}/api/public/logos/${encodeURIComponent(logo)}`, large: false } : { url: `${appUrl(env)}/og-${lang}.jpg`, large: true }
  const canonical = at(m[1] ?? main)

  return {
    lang,
    title,
    description,
    canonical: listed ? canonical : undefined,
    alternates: listed && hosted ? { es: at('es'), en: at('en') } : undefined,
    image,
    siteName: name,
    view: 'box',
    org: { color: org.primary_color, data },
    body: orgBody(data, lang, m[1] ? `/${m[1]}` : '', campaign?.id, hosted),
    jsonld: listed
      ? [{
          '@type': 'NGO',
          '@id': `${home}/#org`,
          name,
          url: org.website || home,
          ...(org.description ? { description: org.description } : {}),
          ...(logo ? { logo: image.url } : {}),
          potentialAction: { '@type': 'DonateAction', name: tr(`Donar a ${name}`, `Donate to ${name}`), target: canonical, recipient: { '@id': `${home}/#org` } },
        }]
      : [],
  }
}

type PublicData = Awaited<ReturnType<typeof publicOrganization>>

/** Primera pantalla de la alcancía: lo que se lee mientras carga la aplicación, que después la reemplaza entera. */
function orgBody(data: PublicData, lang: Lang, prefix: string, campaignId: number | undefined, links: boolean): string {
  const tr = (es: string, en: string) => (lang === 'en' ? en : es)
  const o = data.organization
  const first = data.campaigns.find((c) => c.id === campaignId) ?? data.campaigns[0]
  const causes = data.campaigns
    .map((c) => {
      const title = links && data.campaigns.length > 1 ? `<a href="${esc(`${prefix}/a/${c.slug}`)}">${esc(c.title)}</a>` : esc(c.title)
      return `<article><h3 class="font-display text-xl font-bold text-stone-900">${title}</h3>${c.description ? `<p class="mt-1 whitespace-pre-line text-stone-600">${esc(c.description)}</p>` : ''}</article>`
    })
    .join('')
  return `<div class="min-h-screen"><header class="hero text-center"><div class="mx-auto max-w-xl px-4 pb-16 pt-5 sm:pt-7" style="min-height:42rem"><h1 class="font-display text-3xl font-extrabold leading-tight [overflow-wrap:anywhere] sm:text-[2.75rem]">${esc(o.name)}</h1>${first ? `<p class="mt-1 text-white/85">${esc(first.title)}</p>` : ''}</div></header><main class="relative -mt-8 rounded-t-[2rem] bg-stone-50"><div class="mx-auto flex max-w-5xl flex-col gap-16 px-4 py-12"><section><h2 class="title">${tr('A dónde va tu moneda', 'Where your coin goes')}</h2>${o.description ? `<p class="mx-auto mt-2 max-w-2xl text-center text-lg text-stone-600">${esc(o.description)}</p>` : ''}<div class="mt-7 grid gap-4">${causes}</div></section></div></main></div>`
}

// ---------- Armado del HTML ----------
async function html(req: Request, env: Env, page: Page): Promise<Response> {
  const [shellRes, { views }] = await Promise.all([asset(env, req, '/'), loadBuilt(env, req)])
  if (!shellRes.ok) return new Response('Not found', { status: 404 })
  const locale = page.lang === 'en' ? 'en-US' : 'es-AR'
  const view = page.view ? views[page.view] : undefined
  const meta = (attr: string, name: string, content?: string) => (content ? `<meta ${attr}="${name}" content="${esc(content)}">` : '')
  const versions = Object.entries(page.alternates ?? {})
  const hreflang = versions.length > 1 ? versions : []
  const fallback = page.alternates?.en ?? page.alternates?.es

  const head = [
    `<title>${esc(page.title)}</title>`,
    meta('name', 'description', page.description),
    page.canonical ? `<link rel="canonical" href="${esc(page.canonical)}">` : meta('name', 'robots', 'noindex'),
    ...hreflang.map(([l, href]) => `<link rel="alternate" hreflang="${l}" href="${esc(href)}">`),
    hreflang.length ? `<link rel="alternate" hreflang="x-default" href="${esc(fallback)}">` : '',
    ...(page.image
      ? [
          meta('property', 'og:type', 'website'),
          meta('property', 'og:site_name', page.siteName ?? 'CharityBox'),
          meta('property', 'og:title', page.title),
          meta('property', 'og:description', page.description),
          meta('property', 'og:url', page.canonical),
          meta('property', 'og:locale', locale.replace('-', '_')),
          meta('property', 'og:image', page.image.url),
          ...(page.image.large ? [meta('property', 'og:image:width', '1200'), meta('property', 'og:image:height', '630')] : []),
          meta('name', 'twitter:card', page.image.large ? 'summary_large_image' : 'summary'),
        ]
      : []),
    page.jsonld?.length ? `<script type="application/ld+json">${scriptJson({ '@context': 'https://schema.org', '@graph': page.jsonld })}</script>` : '',
    ...(view?.css ?? []).map((f) => `<link rel="stylesheet" crossorigin href="${f}">`),
    ...(view?.js ?? []).map((f) => `<link rel="modulepreload" crossorigin href="${f}">`),
    page.org?.data ? `<script type="application/json" id="org-data">${scriptJson(page.org.data)}</script>` : '',
  ].filter(Boolean).join('\n    ')

  // El color lo valida el panel (#rrggbb); si algún dato viejo no lo cumple, se deja el de la plataforma.
  const color = /^#[0-9a-f]{6}$/i.test(page.org?.color ?? '') ? page.org!.color : null
  const shades = color ? heroShades(color) : null
  const style = shades ? ` style="--org-color:${color};--hero-from:${shades.from};--hero-to:${shades.to}"` : ''

  // Con funciones: los datos pueden tener "$&", que en un texto de reemplazo es especial.
  let out = (await shellRes.text())
    .replace(/<html[^>]*>/, () => `<html lang="${locale}" data-lang="${page.lang}"${style}>`)
    .replace(/<!--seo-->[\s\S]*?<!--\/seo-->/, () => head)
    .replace('<div id="app"></div>', () => `<div id="app"${page.prerendered ? ' data-prerendered' : ''}>${page.body ?? ''}</div>`)
  if (shades) out = out.replace(/(<meta name="theme-color" content=")[^"]*/, (_, a) => a + shades.from)

  const headers = new Headers(shellRes.headers) // incluye los de seguridad (frontend/public/_headers)
  for (const h of ['etag', 'last-modified', 'content-length', 'cf-cache-status']) headers.delete(h)
  headers.set('Content-Type', 'text/html; charset=utf-8')
  headers.set('Content-Language', page.lang)
  // Depende de quién entra: no puede quedar guardado para otra persona.
  headers.set('Cache-Control', 'private, no-cache')
  return new Response(req.method === 'HEAD' ? null : out, { status: page.status ?? 200, headers })
}

const text = (body: string, type = 'text/plain') =>
  new Response(body, { headers: { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' } })
const notFoundFile = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', 'X-Content-Type-Options': 'nosniff' } })

const robots = (env: Env, known: boolean) =>
  known ? `User-agent: *\nDisallow: /panel\nDisallow: /admin\n\nSitemap: ${appUrl(env)}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n'

/** Mapa del sitio: las páginas de la plataforma y las alcancías que ya reciben donaciones. */
async function sitemap(env: Env, pages: Record<string, Prerendered>): Promise<Response> {
  const origin = appUrl(env)
  const entry = (loc: string, alternates: [string, string][], lastmod?: string) =>
    `<url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${esc(lastmod.slice(0, 10))}</lastmod>` : ''}${alternates.length > 1 ? alternates.map(([l, href]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(href)}"/>`).join('') : ''}</url>`

  const urls = Object.entries(pages).map(([path, p]) => entry(origin + path, Object.entries(p.alternates).map(([l, a]) => [l, origin + a])))
  const orgs = await all(
    env,
    `SELECT * FROM organizations WHERE is_active = 1 AND deleted_at IS NULL 
        AND ((country = 'AR' AND mp_access_token_enc IS NOT NULL) OR (stripe_key_enc IS NOT NULL AND stripe_livemode = 1)) AND slug != 'demo' ORDER BY id LIMIT 20000`,
  )
  for (const org of orgs) {
    const home = publicUrl(env, org)
    if (!subdomainsEnabled(env) && !customDomainIsLive(org)) urls.push(entry(home, [], org.updated_at))
    else for (const l of ['es', 'en']) urls.push(entry(`${home}/${l}`, [['es', `${home}/es`], ['en', `${home}/en`]], org.updated_at))
  }
  return text(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`, 'application/xml')
}
