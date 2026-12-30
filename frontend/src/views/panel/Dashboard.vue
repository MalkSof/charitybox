<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../../lib/api'
import { fmtDateTime, fmtMoney, STATUS_LABELS } from '../../lib/format'
import { can } from '../../lib/auth'

const route = useRoute()
const slug = route.params.slug
const d = ref(null)
const copied = ref(false)
onMounted(async () => { d.value = await api(`/organizations/${slug}/dashboard`) })

// Con donaciones en más de una moneda hay un gráfico por moneda: pesos y dólares no se suman.
const charts = computed(() => (d.value ? [{ currency: d.value.organization.currency, months: d.value.monthly }, ...d.value.monthly_other] : []))
const chartIndex = ref(0)
const chart = computed(() => charts.value[chartIndex.value])
const max = computed(() => Math.max(1, ...(chart.value?.months || []).map((m) => m.total)))
const monthLabel = (m) => new Date(m + '-02').toLocaleDateString('es-AR', { month: 'short' })
// En las puntas el monto se alinea al borde del gráfico para no salirse de la tarjeta.
const amountAlign = (i) => (i < 3 ? 'left-0' : i >= chart.value.months.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2')

const money = (n) => fmtMoney(n, d.value.organization.currency)

async function copy() {
  await navigator.clipboard.writeText(d.value.organization.public_url)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}
function shareWhatsapp() {
  const text = `Sumate con tu aporte a ${d.value.organization.name}: ${d.value.organization.public_url}`
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
}
</script>

<template>
  <div v-if="d" class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-extrabold">Hola 👋</h1>
        <p class="text-stone-500">Así viene la alcancía de {{ d.organization.name }}</p>
      </div>
    </div>

    <div v-if="!d.organization.accepts_payments" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
      <p class="text-sm text-amber-900"><strong>Falta un paso:</strong> conectá {{ d.organization.country === 'AR' ? 'MercadoPago o Stripe' : 'tu cuenta de Stripe' }} para empezar a recibir donaciones.</p>
      <RouterLink v-if="can(slug, 'mercadopago.gestionar')" :to="`/panel/${slug}/cobros`" class="btn-primary">Conectar cobros</RouterLink>
    </div>

    <div class="card flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <p class="text-xs font-semibold uppercase tracking-wide text-stone-500">Tu alcancía está en</p>
        <a :href="d.organization.public_url" target="_blank" rel="noopener" class="truncate text-lg font-bold text-teal-700 hover:underline">{{ d.organization.public_url.replace('https://', '') }}</a>
      </div>
      <div class="flex gap-2">
        <button class="btn-ghost" @click="copy">{{ copied ? '¡Copiado!' : 'Copiar link' }}</button>
        <button class="btn-primary !bg-emerald-600" @click="shareWhatsapp">WhatsApp</button>
      </div>
    </div>

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div class="card"><p class="text-sm text-stone-500">Recaudado total</p><p class="mt-1 text-2xl font-extrabold">{{ money(d.stats.total) }}</p><p v-for="o in d.stats.other" :key="o.currency" class="font-bold text-stone-600">+ {{ fmtMoney(o.total, o.currency) }}</p></div>
      <div class="card"><p class="text-sm text-stone-500">Este mes</p><p class="mt-1 text-2xl font-extrabold">{{ money(d.stats.this_month) }}</p><p v-for="o in d.stats.other" :key="o.currency" class="font-bold text-stone-600">+ {{ fmtMoney(o.this_month, o.currency) }}</p></div>
      <div class="card"><p class="text-sm text-stone-500">Donaciones</p><p class="mt-1 text-2xl font-extrabold">{{ d.stats.count }}</p></div>
      <div class="card"><p class="text-sm text-stone-500">Donantes únicos</p><p class="mt-1 text-2xl font-extrabold">{{ d.stats.donors }}</p></div>
    </div>

    <div class="card">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="font-bold">Últimos 12 meses</h2>
        <div v-if="charts.length > 1" class="flex gap-1" role="group" aria-label="Moneda del gráfico">
          <button v-for="(x, i) in charts" :key="x.currency" type="button" class="rounded-lg px-2.5 py-1 text-xs font-semibold" :class="i === chartIndex ? 'bg-teal-700 text-white' : 'bg-stone-100 text-stone-600'" :aria-pressed="i === chartIndex" @click="chartIndex = i">{{ x.currency }}</button>
        </div>
      </div>
      <div class="mt-5 flex h-44 items-end gap-1.5">
        <div v-for="(m, i) in chart.months" :key="m.month" class="group flex min-w-0 flex-1 flex-col items-center gap-1">
          <!-- El monto flota sobre la barra: si ocupara lugar, los montos grandes ensancharían la columna y el gráfico se saldría de la tarjeta. -->
          <div class="relative h-4 w-full">
            <span class="pointer-events-none absolute bottom-0 z-10 whitespace-nowrap rounded bg-white px-1 text-[10px] text-stone-600 opacity-0 shadow-sm ring-1 ring-stone-200 group-hover:opacity-100" :class="amountAlign(i)">{{ fmtMoney(m.total, chart.currency) }}</span>
          </div>
          <div class="w-full rounded-t-md bg-teal-600/80 transition group-hover:bg-teal-700" :style="{ height: Math.max(2, (m.total / max) * 130) + 'px' }" />
          <span class="text-[10px] capitalize text-stone-500">{{ monthLabel(m.month) }}</span>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="flex items-center justify-between">
        <h2 class="font-bold">Movimientos recientes</h2>
        <RouterLink :to="`/panel/${slug}/donaciones`" class="text-sm font-semibold text-teal-700">Ver todas →</RouterLink>
      </div>
      <ul class="mt-3 divide-y divide-stone-100">
        <li v-for="r in d.recent" :key="r.uuid" class="flex items-center justify-between gap-3 py-2.5 text-sm">
          <div class="min-w-0">
            <p class="truncate font-medium">{{ r.is_anonymous ? 'Anónimo' : r.donor_name || 'Sin nombre' }} <span class="text-stone-400">· {{ r.campaign || 'General' }}</span></p>
            <p class="text-xs text-stone-500">{{ fmtDateTime(r.paid_at || r.created_at) }}</p>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <span class="rounded-full px-2 py-0.5 text-xs" :class="STATUS_LABELS[r.status]?.[1]">{{ STATUS_LABELS[r.status]?.[0] }}</span>
            <span class="font-semibold">{{ fmtMoney(r.amount, r.currency) }}</span>
          </div>
        </li>
        <li v-if="!d.recent.length" class="py-4 text-center text-sm text-stone-500">Todavía no hay donaciones. ¡Compartí tu link!</li>
      </ul>
    </div>
  </div>
</template>
