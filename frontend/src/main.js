import { createApp, createSSRApp } from 'vue'
import { movedUrl } from './lib/moved'
import App from './App.vue'
import { router } from './router'
import './style.css'

async function start() {
  // La portada y las guías ya vienen dibujadas desde el build: Vue se engancha a ese HTML en vez de rehacerlo.
  const prerendered = document.getElementById('app').hasAttribute('data-prerendered')
  const app = (prerendered ? createSSRApp : createApp)(App).use(router)
  await router.isReady().catch(() => {})
  app.mount('#app')
}

const moved = movedUrl()
if (moved) location.replace(moved)
else start()
