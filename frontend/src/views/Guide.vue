<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BrandMark from '../components/BrandMark.vue'
import LangSwitch from '../components/LangSwitch.vue'
import { GUIDE_CONTENT } from '../content/guides'
import { GUIDES, pageAt } from '../content/pages'
import { lang, SIGNUP, t } from '../lib/i18n'

const route = useRoute()
const key = computed(() => pageAt(route.path)?.page.key)
const guide = computed(() => GUIDE_CONTENT[key.value]?.[lang])
const others = computed(() => GUIDES.filter((g) => g.key !== key.value && g[lang]).map((g) => g[lang]))
</script>

<template>
  <div v-if="guide" class="min-h-screen bg-stone-50">
    <div class="hero">
      <header class="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-5">
        <BrandMark light />
        <nav class="flex items-center gap-1 text-sm font-semibold">
          <LangSwitch class="rounded-xl px-3 py-3 hover:bg-white/10" />
          <RouterLink :to="SIGNUP" class="whitespace-nowrap rounded-xl bg-white px-4 py-3 text-stone-900 hover:bg-amber-100">{{ t('Crear alcancía', 'Create a box') }}</RouterLink>
        </nav>
      </header>
      <div class="mx-auto max-w-3xl px-5 pb-20 pt-8 sm:pb-24 sm:pt-12">
        <h1 class="font-display text-4xl font-extrabold leading-tight tracking-tight [text-wrap:balance] sm:text-6xl">{{ guide.h1 }}</h1>
        <p class="mt-5 text-lg text-white/90 sm:text-xl">{{ guide.intro }}</p>
      </div>
    </div>

    <main class="relative -mt-8 rounded-t-[2rem] bg-stone-50">
      <article class="mx-auto max-w-3xl px-5 py-14 text-lg text-stone-700">
        <section v-for="s in guide.sections" :key="s.h" class="mb-12">
          <h2 class="font-display text-3xl font-extrabold leading-tight text-stone-900">{{ s.h }}</h2>
          <p v-for="p in s.p" :key="p" class="mt-4">{{ p }}</p>
          <ul v-if="s.list" class="mt-4 list-disc space-y-2 pl-6 marker:text-amber-500">
            <li v-for="i in s.list" :key="i">{{ i }}</li>
          </ul>
          <ol v-if="s.steps" class="mt-4 list-decimal space-y-2 pl-6 marker:font-bold marker:text-teal-700">
            <li v-for="i in s.steps" :key="i">{{ i }}</li>
          </ol>
        </section>

        <section>
          <h2 class="font-display text-3xl font-extrabold leading-tight text-stone-900">{{ t('Preguntas frecuentes', 'Common questions') }}</h2>
          <template v-for="q in guide.faq" :key="q[0]">
            <h3 class="mt-6 text-xl font-bold text-stone-900">{{ q[0] }}</h3>
            <p class="mt-1">{{ q[1] }}</p>
          </template>
        </section>

        <div class="mt-14 rounded-[1.75rem] bg-amber-400 p-7 text-center text-amber-950 sm:p-10">
          <h2 class="font-display text-3xl font-extrabold leading-tight">{{ t('Creá la alcancía de tu institución', 'Create your organization’s box') }}</h2>
          <p class="mt-2">{{ t('Gratis y en menos de dos minutos.', 'Free, and it takes under two minutes.') }}</p>
          <RouterLink :to="SIGNUP" class="mt-6 inline-block rounded-2xl bg-stone-900 px-7 py-4 font-display font-extrabold text-white hover:bg-stone-800">{{ t('Crearla gratis', 'Create it for free') }}</RouterLink>
        </div>

        <nav class="mt-14 border-t border-stone-200 pt-8" :aria-label="t('Más guías', 'More guides')">
          <h2 class="font-bold text-stone-900">{{ t('Seguí leyendo', 'Keep reading') }}</h2>
          <ul class="mt-3 space-y-2">
            <li v-for="o in others" :key="o.path"><RouterLink :to="o.path" class="text-teal-700 underline decoration-teal-700/30 underline-offset-4 hover:decoration-teal-700">{{ o.nav }}</RouterLink></li>
          </ul>
        </nav>
      </article>
    </main>
  </div>
</template>
