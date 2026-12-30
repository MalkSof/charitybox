<script setup>
// Cambia entre español e inglés. Donde cada idioma tiene su dirección es un link común, que también siguen los
// buscadores; en el resto (panel, pago) se recuerda la elección y se recarga la misma página.
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { pageAt } from '../content/pages'
import { lang, rememberLang, t } from '../lib/i18n'
import { isPlatformHost } from '../lib/tenant'

const other = t('en', 'es')
const route = useRoute()
const href = computed(() => {
  const path = route.path
  if (typeof location !== 'undefined' && !isPlatformHost()) {
    if (path.endsWith('/gracias')) return null
    return `/${other}${path.replace(/^\/(es|en)(?=\/|$)/, '')}`.replace(/\/$/, '')
  }
  if (path === '/') return `/${other}`
  if (path === '/ingresar' || path === '/login') return t('/login', '/ingresar')
  const found = pageAt(path)
  return found ? (found.page[other]?.path ?? `/${other}`) : null
})
function choose(e) {
  rememberLang(other)
  if (href.value) return
  e.preventDefault()
  location.reload()
}
</script>

<template>
  <a :href="href || '#'" :hreflang="other" :lang="other" :data-current="lang" @click="choose">{{ t('English', 'Español') }}</a>
</template>
