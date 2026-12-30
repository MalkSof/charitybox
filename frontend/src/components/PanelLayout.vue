<script setup>
import { PROMOS, promoUrl } from '../lib/promos'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { auth, can, logout, orgBySlug } from '../lib/auth'
import { LOGIN, t } from '../lib/i18n'
import BrandMark from './BrandMark.vue'
import LangSwitch from './LangSwitch.vue'

const route = useRoute()
const router = useRouter()
const open = ref(false)
const slug = computed(() => route.params.slug)
const org = computed(() => orgBySlug(slug.value))

const links = computed(() => [
  { to: '', label: t('Inicio', 'Home'), icon: '◎', perm: 'dashboard.ver' },
  { to: 'alcancias', label: t('Alcancías', 'Boxes'), icon: '◫', perm: 'alcancias.ver' },
  { to: 'donaciones', label: t('Donaciones', 'Donations'), icon: '♡', perm: 'donaciones.ver' },
  { to: 'cobros', label: t('Cobros', 'Payments'), icon: '⇄', perm: 'mercadopago.gestionar' },
  { to: 'configuracion', label: t('Institución', 'Organization'), icon: '✎', perm: 'institucion.editar' },
  { to: 'equipo', label: t('Equipo', 'Team'), icon: '☺', perm: 'equipo.gestionar' },
  { to: 'dominio', label: t('Dominio propio', 'Custom domain'), icon: '◍', perm: 'dominio.gestionar' },
].filter((l) => can(slug.value, l.perm)))

async function salir() {
  await logout()
  router.push(LOGIN)
}
</script>

<template>
  <div v-if="!org" class="grid min-h-screen place-items-center p-6 text-center">
    <div>
      <p class="text-stone-600">{{ t('No tenés acceso a esta institución.', 'You don’t have access to this organization.') }}</p>
      <RouterLink to="/panel" class="btn-ghost mt-4">{{ t('Volver', 'Back') }}</RouterLink>
    </div>
  </div>
  <div v-else class="min-h-screen lg:flex">
    <aside class="border-b border-stone-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
      <div class="flex items-center justify-between p-4">
        <BrandMark />
        <button class="btn-ghost px-3 lg:hidden" @click="open = !open" :aria-label="t('Menú', 'Menu')">☰</button>
      </div>
      <div :class="open ? 'block' : 'hidden lg:block'" class="px-3 pb-4">
        <RouterLink to="/panel" class="mb-3 block rounded-xl bg-stone-50 px-3 py-2.5 ring-1 ring-stone-200 hover:bg-stone-100">
          <p class="text-[11px] uppercase tracking-wide text-stone-500">{{ t('Institución', 'Organization') }}</p>
          <p class="truncate font-semibold">{{ org.name }}</p>
        </RouterLink>
        <nav class="space-y-0.5">
          <RouterLink
            v-for="l in links" :key="l.to" :to="`/panel/${slug}${l.to ? '/' + l.to : ''}`"
            class="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-stone-600 hover:bg-stone-100"
            exact-active-class="!bg-teal-50 !text-teal-800 font-semibold"
            @click="open = false"
          >
            <span class="w-4 text-center">{{ l.icon }}</span>{{ l.label }}
          </RouterLink>
        </nav>
        <a :href="promoUrl(PROMOS.malka, 'panel')" target="_blank" rel="noopener sponsored" class="mt-6 block rounded-xl bg-stone-900 p-3 text-white hover:bg-stone-800">
          <p class="text-[10px] font-semibold uppercase tracking-widest text-amber-300">Malka Digital</p>
          <p class="mt-0.5 text-sm font-semibold leading-snug">{{ t('¿Tu institución necesita una web, una app o un sistema?', 'Does your organization need a website, an app or a system?') }}</p>
          <p class="mt-1 text-xs text-amber-300">{{ t('Hablemos →', 'Let’s talk →') }}</p>
        </a>
        <a :href="promoUrl(PROMOS.parnasa, 'panel')" target="_blank" rel="noopener sponsored" class="mt-2 block rounded-xl bg-sky-50 p-3 ring-1 ring-sky-100 hover:bg-sky-100">
          <p class="text-[10px] font-semibold uppercase tracking-widest text-sky-700">Parnasá</p>
          <p class="mt-0.5 text-sm font-semibold leading-snug text-sky-950">{{ t('Tu maaser y tu presupuesto, en orden y con IA', 'Your maaser and your budget, organized with AI') }}</p>
        </a>
        <div class="mt-6 space-y-2 border-t border-stone-100 pt-4 text-sm">
          <a :href="org.public_url" target="_blank" rel="noopener" class="block truncate px-3 text-teal-700 hover:underline">{{ t('Ver alcancía ↗', 'View box ↗') }}</a>
          <RouterLink v-if="auth.user?.is_superadmin" to="/admin" class="block px-3 text-stone-600 hover:underline">{{ t('Admin plataforma', 'Platform admin') }}</RouterLink>
          <LangSwitch class="block px-3 text-stone-500 hover:text-stone-800" />
          <button class="px-3 text-stone-500 hover:text-stone-800" @click="salir">{{ t('Cerrar sesión', 'Sign out') }}</button>
        </div>
      </div>
    </aside>
    <main class="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
      <RouterView :key="slug" />
    </main>
  </div>
</template>
