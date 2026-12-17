<script setup>
// Últimos donantes: la moneda más reciente destacada y el resto en tarjetas.
import { computed } from 'vue'
import { fmtAgo, fmtMoney } from '../lib/format'

const props = defineProps({
  donations: { type: Array, default: () => [] },
  campaigns: { type: Array, default: () => [] },
})

const COLORS = ['#be123c', '#c2410c', '#a16207', '#15803d', '#0e7490', '#1d4ed8', '#7e22ce', '#4d7c0f']

const donors = computed(() =>
  props.donations.map((d) => {
    const anonymous = d.name === 'Anónimo'
    const hash = [...d.name].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) >>> 0, 7)
    return {
      ...d,
      name: anonymous ? 'Alguien en silencio' : d.name,
      initials: anonymous ? '♥' : d.name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase(),
      color: anonymous ? '#78716c' : COLORS[hash % COLORS.length],
      ago: fmtAgo(d.paid_at),
      campaign: props.campaigns.length > 1 ? props.campaigns.find((c) => c.id === d.campaign_id)?.title : null,
    }
  }),
)
const latest = computed(() => donors.value[0])
const rest = computed(() => donors.value.slice(1))
</script>

<template>
  <section aria-labelledby="donantes">
    <div class="text-center">
      <h2 id="donantes" class="text-2xl font-extrabold text-stone-900 sm:text-3xl">Últimos donantes</h2>
      <p class="mt-1 text-stone-500">{{ latest ? 'Gracias a quienes ya pusieron su moneda' : 'La alcancía está esperando su primera moneda. ¿Empezás vos?' }}</p>
    </div>

    <template v-if="latest">
      <article class="latest mt-6">
        <span class="avatar h-12 w-12 text-lg sm:h-16 sm:w-16 sm:text-xl" :style="{ '--c': latest.color }" aria-hidden="true">{{ latest.initials }}</span>
        <div class="min-w-0 flex-1">
          <p class="text-xs font-bold text-amber-800">La última moneda · {{ latest.ago }}</p>
          <div class="flex items-baseline justify-between gap-3">
            <p class="min-w-0 text-xl font-extrabold text-stone-900 [overflow-wrap:anywhere]">{{ latest.name }}</p>
            <span class="amount text-lg sm:text-xl">{{ fmtMoney(latest.amount) }}</span>
          </div>
          <p v-if="latest.message" class="mt-0.5 text-stone-700 [overflow-wrap:anywhere]">“{{ latest.message }}”</p>
          <p v-else-if="latest.campaign" class="text-sm text-stone-600">para {{ latest.campaign }}</p>
        </div>
      </article>

      <ul class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="(d, i) in rest" :key="i" class="flex items-start gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70">
          <span class="avatar h-11 w-11 text-sm" :style="{ '--c': d.color }" aria-hidden="true">{{ d.initials }}</span>
          <div class="min-w-0 flex-1">
            <div class="flex items-start justify-between gap-2">
              <p class="min-w-0 truncate font-bold text-stone-900">{{ d.name }}</p>
              <span class="amount text-sm">{{ fmtMoney(d.amount) }}</span>
            </div>
            <p v-if="d.message" class="mt-1 line-clamp-3 text-sm text-stone-700 [overflow-wrap:anywhere]">“{{ d.message }}”</p>
            <p class="mt-0.5 text-xs text-stone-500">{{ d.ago }}<template v-if="d.campaign"> · {{ d.campaign }}</template></p>
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.latest {
  display: flex; align-items: center; gap: 1rem; padding: 1.25rem; border-radius: 1.5rem;
  background: linear-gradient(120deg, #fffbeb, #fef3c7 60%, #fde68a);
  box-shadow: 0 0 0 1px #fcd34d, 0 10px 28px rgb(180 83 9 / .12);
}
.avatar {
  display: grid; flex-shrink: 0; place-items: center; border-radius: 9999px; font-weight: 800;
  color: var(--c); background: color-mix(in srgb, var(--c) 14%, white);
}
.latest .avatar { color: #fff; background: var(--c); box-shadow: 0 0 0 4px #fff; }
.amount { flex-shrink: 0; font-weight: 800; color: #92400e; white-space: nowrap; }
</style>
