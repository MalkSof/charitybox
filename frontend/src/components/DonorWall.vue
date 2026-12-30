<script setup>
// Últimos donantes: cada persona es una moneda. La más reciente va destacada, con su dedicatoria en grande.
import { computed } from 'vue'
import { fmtAgo, fmtMoney } from '../lib/format'
import { t } from '../lib/i18n'
import { vReveal } from '../lib/motion'
import CountUp from './CountUp.vue'
import GoldCoin from './GoldCoin.vue'

const props = defineProps({
  donations: { type: Array, default: () => [] },
  campaigns: { type: Array, default: () => [] },
  currency: { type: String, default: 'ARS' },
  canDonate: Boolean,
})
defineEmits(['donate'])

const donors = computed(() =>
  props.donations.map((d) => {
    const anonymous = d.name === 'Anónimo'
    return {
      ...d,
      name: anonymous ? t('Alguien en silencio', 'Someone, quietly') : d.name,
      initials: anonymous ? '♥' : d.name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase(),
      ago: fmtAgo(d.paid_at),
      campaign: props.campaigns.length > 1 ? props.campaigns.find((c) => c.id === d.campaign_id)?.title : null,
    }
  }),
)
const latest = computed(() => donors.value[0])
const rest = computed(() => donors.value.slice(1))
const raised = computed(() => props.campaigns.reduce((sum, c) => sum + Number(c.raised || 0), 0))
const others = computed(() => {
  const sums = {}
  for (const c of props.campaigns) for (const o of c.raised_other || []) sums[o.currency] = (sums[o.currency] || 0) + o.amount
  return Object.entries(sums).map(([currency, amount]) => ({ currency, amount }))
})
const money = (n) => fmtMoney(n, props.currency)
const count = computed(() => props.campaigns.reduce((sum, c) => sum + Number(c.donors_count || 0), 0))
</script>

<template>
  <section aria-labelledby="donantes">
    <h2 id="donantes" v-reveal class="title">{{ t('Últimos donantes', 'Latest donors') }}</h2>

    <template v-if="latest">
      <p v-if="raised > 0 || others.length" v-reveal="80" class="mt-2 text-center text-lg text-stone-600">
        <CountUp :value="count" class="font-bold text-stone-900" /> {{ count === 1 ? t('aporte ya sumó', 'gift has raised') : t('aportes ya sumaron', 'gifts have raised') }}
        <CountUp v-if="raised > 0" :value="raised" :format="money" class="font-bold text-stone-900" />
        <template v-for="(o, i) in others" :key="o.currency">{{ i || raised > 0 ? t(' y ', ' and ') : '' }}<strong class="text-stone-900">{{ fmtMoney(o.amount, o.currency) }}</strong></template>
      </p>

      <article v-reveal="140" class="latest">
        <GoldCoin :size="92" shine class="flip-in" aria-hidden="true">{{ latest.initials }}</GoldCoin>
        <div class="min-w-0 flex-1">
          <p v-if="latest.message" class="quote">“{{ latest.message }}”</p>
          <p :class="latest.message ? 'mt-2 text-stone-700' : 'quote'">
            <strong>{{ latest.name }}</strong> {{ t('puso', 'gave') }} <strong>{{ fmtMoney(latest.amount, latest.currency) }}</strong><template v-if="latest.campaign"> {{ t('para', 'for') }} {{ latest.campaign }}</template>
          </p>
          <p class="mt-1 text-sm font-medium text-amber-800 first-letter:uppercase">{{ latest.ago }}</p>
        </div>
      </article>

      <ul class="mt-6 gap-3 sm:columns-2 lg:columns-3">
        <li v-for="(d, i) in rest" :key="i" v-reveal="(i % 3) * 80" class="donor">
          <GoldCoin :size="46" aria-hidden="true">{{ d.initials }}</GoldCoin>
          <div class="min-w-0 flex-1">
            <div class="flex items-baseline justify-between gap-2">
              <p class="min-w-0 truncate font-bold text-stone-900">{{ d.name }}</p>
              <span class="shrink-0 font-display font-extrabold text-stone-900">{{ fmtMoney(d.amount, d.currency) }}</span>
            </div>
            <p v-if="d.message" class="mt-1 line-clamp-3 text-stone-700 [overflow-wrap:anywhere]">“{{ d.message }}”</p>
            <p class="mt-0.5 text-sm text-stone-500 first-letter:uppercase">{{ d.ago }}<template v-if="d.campaign">{{ t(', para', ', for') }} {{ d.campaign }}</template></p>
          </div>
        </li>
      </ul>
    </template>

    <div v-else v-reveal="100" class="mt-6 text-center">
      <div class="flex justify-center gap-3" aria-hidden="true">
        <span v-for="i in 5" :key="i" class="ghost" :class="{ first: i === 3 }" />
      </div>
      <p class="mx-auto mt-5 max-w-md text-lg text-stone-600">{{ t('Todavía no hay monedas en esta alcancía. La primera puede ser la tuya.', 'There are no coins in this box yet. The first could be yours.') }}</p>
      <button v-if="canDonate" type="button" class="btn-gold mt-5" @click="$emit('donate')">{{ t('Poner la primera moneda', 'Put in the first coin') }}</button>
    </div>
  </section>
</template>

<style scoped>
.latest {
  display: flex; align-items: center; gap: 1.25rem; max-width: 46rem; margin: 1.75rem auto 0; padding: 1.5rem; border-radius: 1.75rem;
  background: linear-gradient(115deg, #fffdf5, #fef6d8 70%, #fdeab0); box-shadow: 0 0 0 1px #f6dc93, 0 18px 40px -18px rgb(180 83 9 / .35);
}
.quote { font-family: var(--font-display); font-size: 1.375rem; line-height: 1.25; font-weight: 600; color: #1c1917; overflow-wrap: anywhere; text-wrap: balance; }
.donor {
  display: flex; align-items: flex-start; gap: .85rem; margin-bottom: .75rem; padding: 1rem; break-inside: avoid; border-radius: 1.25rem; background: #fff;
  box-shadow: 0 0 0 1px rgb(231 229 228 / .8), 0 8px 20px -14px rgb(28 25 23 / .25);
}
.reveal-in .flip-in { animation: flip-in 1s cubic-bezier(.2, .8, .3, 1) .25s backwards; }
.ghost { width: 46px; height: 46px; border: 2.5px dashed #d6d3d1; border-radius: 9999px; }
.ghost.first { border: 0; background: radial-gradient(circle at 32% 24%, #fffbeb, #fde68a 26%, #fbbf24 62%, #e08a0b); animation: wait 2.2s ease-in-out infinite; }
@media (max-width: 639px) { .latest .flip-in { --s: 68px !important; } }
@media (min-width: 640px) {
  .latest { gap: 1.75rem; padding: 2rem; }
  .quote { font-size: 1.75rem; }
}
@keyframes flip-in { from { transform: rotateY(-540deg) scale(.6); } }
@keyframes wait { 50% { transform: translateY(-8px); box-shadow: 0 14px 14px -8px rgb(120 53 15 / .3); } }
@media (prefers-reduced-motion: reduce) { .reveal-in .flip-in, .ghost.first { animation: none; } }
</style>
