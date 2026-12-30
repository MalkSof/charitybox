// Solo para el build: dibuja en HTML las páginas públicas de la plataforma (scripts/prerender.mjs).
import { createSSRApp } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { renderToString } from 'vue/server-renderer'
import App from './App.vue'
import Guide from './views/Guide.vue'
import Landing from './views/Landing.vue'

export { faq } from './content/faq'
export { GUIDE_CONTENT } from './content/guides'
export { LANGS, PAGES } from './content/pages'

const VIEWS = { landing: Landing, signup: null }

/** HTML de la página, o '' si es un formulario que no aporta nada dibujado de antemano. */
export async function render(page, path) {
  const component = page.guide ? Guide : VIEWS[page.key]
  if (!component) return ''
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:any(.*)*', component }] })
  await router.push(path)
  return renderToString(createSSRApp(App).use(router))
}
