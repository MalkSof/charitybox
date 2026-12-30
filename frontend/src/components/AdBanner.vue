<script setup>
// Publicidad de la plataforma: así CharityBox es gratis para las instituciones.
import { computed } from 'vue'
import { t } from '../lib/i18n'
import { PROMOS, promoUrl } from '../lib/promos'

const props = defineProps({
  ad: { type: Object, default: null },
  place: { type: String, default: 'alcancia' },
  // Qué productos mostrar y en qué orden.
  only: { type: Array, default: () => ['parnasa', 'malka'] },
})
const items = computed(() => (props.ad?.enabled === false ? [] : props.only.map((k) => PROMOS[k]).filter(Boolean)))
</script>

<template>
  <div v-if="items.length" class="grid gap-3" :class="items.length > 1 ? 'sm:grid-cols-2' : ''">
    <a
      v-for="p in items" :key="p.key"
      :href="promoUrl(p, place)"
      target="_blank"
      rel="noopener sponsored"
      class="promo group"
      :class="p.key"
    >
      <span class="mark">{{ p.mark }}</span>
      <span class="min-w-0 flex-1">
        <span class="block text-[10px] font-semibold uppercase tracking-widest opacity-75">{{ t('Publicidad', 'Ad') }} · {{ p.brand }}</span>
        <span class="mt-0.5 block font-display text-base font-bold leading-snug">{{ p.headline }}</span>
        <span class="mt-1 block text-sm opacity-80">{{ p.text }}</span>
        <span class="cta">{{ p.cta }} →</span>
      </span>
    </a>
  </div>
</template>

<style scoped>
.promo { display: flex; gap: 1rem; padding: 1.25rem; border-radius: 1.25rem; color: #fff; text-align: left; transition: transform .2s, box-shadow .2s; }
.promo:hover { transform: translateY(-2px); box-shadow: 0 14px 30px -16px rgb(0 0 0 / .5); }
.promo.malka { background: linear-gradient(135deg, #1c1917, #3a332e); }
.promo.parnasa { background: linear-gradient(135deg, #0b4f7f, #18b6c9); }
.mark { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; flex-shrink: 0; border-radius: .9rem; font-weight: 900; font-size: 1.2rem; }
.malka .mark { background: #fbbf24; color: #1c1917; }
.parnasa .mark { background: #fff; color: #0b4f7f; }
.cta { display: inline-block; margin-top: .75rem; padding: .4rem .8rem; border-radius: .6rem; background: rgb(255 255 255 / .14); font-size: .8rem; font-weight: 700; }
.group:hover .cta { background: rgb(255 255 255 / .26); }
</style>
