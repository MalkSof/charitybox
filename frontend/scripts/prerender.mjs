// Después de "vite build": genera dist/_prerender/pages.json con las páginas públicas ya dibujadas, su título,
// descripción y datos estructurados. El Worker (worker/src/pages.ts) arma con eso el HTML que se entrega.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'

const root = fileURLToPath(new URL('..', import.meta.url))
const ssrDir = `${root}dist-ssr`
const self = fileURLToPath(import.meta.url)

if (process.argv[2]) {
  // Un proceso por idioma: los textos se resuelven al cargar los módulos.
  const lang = process.argv[2]
  globalThis.__CB_LANG__ = lang
  const { faq, GUIDE_CONTENT, PAGES, render } = await import(`${ssrDir}/entry-server.js`)
  const questions = (list) => ({ '@type': 'FAQPage', mainEntity: list.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })
  const out = {}
  for (const page of PAGES) {
    const p = page[lang]
    if (!p) continue
    // {origin} lo completa el Worker con el dominio de la plataforma.
    const url = `{origin}${p.path}`
    let jsonld = []
    if (page.key === 'landing') {
      jsonld = [
        { '@type': 'Organization', '@id': '{origin}/#org', name: 'CharityBox', url: '{origin}/', logo: '{origin}/icon-512.png', parentOrganization: { '@type': 'Organization', name: 'Malka Digital', url: 'https://malkadigital.com/' } },
        { '@type': 'WebSite', '@id': '{origin}/#website', name: 'CharityBox', url: '{origin}/', inLanguage: ['es', 'en'], publisher: { '@id': '{origin}/#org' } },
        { '@type': 'WebApplication', name: 'CharityBox', url, description: p.description, inLanguage: lang, applicationCategory: 'BusinessApplication', operatingSystem: 'Web', offers: { '@type': 'Offer', price: '0', priceCurrency: lang === 'en' ? 'USD' : 'ARS' } },
        questions(faq[lang]),
      ]
    } else if (page.guide) {
      const guide = GUIDE_CONTENT[page.key][lang]
      jsonld = [
        { '@type': 'Article', headline: guide.h1, description: p.description, inLanguage: lang, mainEntityOfPage: url, image: `{origin}/og-${lang}.jpg`, author: { '@type': 'Organization', name: 'CharityBox', url: '{origin}/' }, publisher: { '@type': 'Organization', name: 'CharityBox', logo: { '@type': 'ImageObject', url: '{origin}/icon-512.png' } } },
        { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'CharityBox', item: `{origin}/${lang}` }, { '@type': 'ListItem', position: 2, name: p.nav, item: url }] },
        questions(guide.faq),
      ]
    }
    out[p.path] = {
      lang, view: page.guide ? 'guide' : page.key, title: p.title, description: p.description, jsonld, body: await render(page, p.path),
      alternates: Object.fromEntries(['es', 'en'].filter((l) => page[l]).map((l) => [l, page[l].path])),
    }
  }
  writeFileSync(`${ssrDir}/${lang}.json`, JSON.stringify(out))
} else {
  const { build } = await import('vite')
  await build({ root, configFile: false, logLevel: 'warn', plugins: [vue({ template: { compilerOptions: { comments: false } } })], build: { ssr: 'src/entry-server.js', outDir: ssrDir, emptyOutDir: true } })
  const pages = {}
  for (const lang of ['es', 'en']) {
    execFileSync(process.execPath, [self, lang], { cwd: root, stdio: 'inherit' })
    Object.assign(pages, JSON.parse(readFileSync(`${ssrDir}/${lang}.json`, 'utf8')))
  }
  mkdirSync(`${root}dist/_prerender`, { recursive: true })
  // Estilos y código de cada pantalla, para pedirlos desde el HTML sin esperar a que arranque la aplicación.
  const manifest = JSON.parse(readFileSync(`${root}dist/.vite/manifest.json`, 'utf8'))
  const assets = (view, seen = new Set()) => {
    const chunk = manifest[view]
    if (!chunk || seen.has(view) || chunk.isEntry) return { css: [], js: [] }
    seen.add(view)
    const inner = (chunk.imports || []).map((i) => assets(i, seen))
    return { css: [...inner.flatMap((a) => a.css), ...(chunk.css || []).map((f) => `/${f}`)], js: [`/${chunk.file}`, ...inner.flatMap((a) => a.js)] }
  }
  const views = { landing: assets('src/views/Landing.vue'), guide: assets('src/views/Guide.vue'), box: assets('src/views/PublicBox.vue') }
  writeFileSync(`${root}dist/_prerender/pages.json`, JSON.stringify({ pages, views }))
  rmSync(ssrDir, { recursive: true })
  console.log(`Páginas generadas: ${Object.keys(pages).join(' ')}`)
}
