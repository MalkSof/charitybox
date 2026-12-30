<script setup>
import { onMounted, ref, watch } from 'vue'
import { api } from '../lib/api'
import { auth } from '../lib/auth'
import { fmtMoney } from '../lib/format'
import BrandMark from '../components/BrandMark.vue'

const res = ref(null)
const q = ref('')
const error = ref('')
async function load() {
  try { res.value = await api(`/admin/organizations?q=${encodeURIComponent(q.value)}`) } catch (e) { error.value = e.message }
}
onMounted(load)
let t
watch(q, () => { clearTimeout(t); t = setTimeout(load, 300) })
async function toggle(o) {
  if (!confirm(`¿${o.is_active ? 'Suspender' : 'Reactivar'} ${o.name}?`)) return
  await api(`/admin/organizations/${o.slug}/toggle`, { method: 'POST' })
  load()
}
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6 px-4 py-8">
    <div class="flex items-center justify-between"><BrandMark /><RouterLink to="/panel" class="btn-ghost">Mi panel</RouterLink></div>
    <p v-if="error || !auth.user?.is_superadmin" class="card text-red-700">{{ error || 'Sin acceso.' }}</p>
    <template v-if="res">
      <h1 class="text-2xl font-extrabold">Plataforma</h1>
      <div class="grid gap-4 sm:grid-cols-3">
        <div class="card"><p class="text-sm text-stone-500">Instituciones</p><p class="text-2xl font-extrabold">{{ res.stats.organizations }}</p></div>
        <div class="card"><p class="text-sm text-stone-500">Con MercadoPago / Stripe</p><p class="text-2xl font-extrabold">{{ res.stats.with_mercadopago }} / {{ res.stats.with_stripe }}</p></div>
        <div class="card"><p class="text-sm text-stone-500">Dominios pagos activos</p><p class="text-2xl font-extrabold">{{ res.stats.custom_domains }}</p></div>
      </div>
      <input v-model="q" class="input max-w-sm" placeholder="Buscar institución" />
      <div class="card overflow-x-auto !p-0">
        <table class="w-full min-w-[800px] text-sm">
          <thead class="bg-stone-50 text-left text-xs uppercase text-stone-500"><tr><th class="px-4 py-3">Institución</th><th class="px-4 py-3">MP</th><th class="px-4 py-3">Dominio propio</th><th class="px-4 py-3 text-right">Recaudado</th><th class="px-4 py-3">Alta</th><th class="px-4 py-3" /></tr></thead>
          <tbody class="divide-y divide-stone-100">
            <tr v-for="o in res.data" :key="o.slug" :class="o.is_active ? '' : 'opacity-50'">
              <td class="px-4 py-3"><p class="font-medium">{{ o.name }}</p><a :href="o.public_url" target="_blank" rel="noopener" class="text-xs text-teal-700">{{ o.public_url }}</a></td>
              <td class="px-4 py-3">{{ [o.mercadopago && 'MercadoPago', o.stripe && 'Stripe'].filter(Boolean).join(' y ') || '—' }}</td>
              <td class="px-4 py-3">{{ o.custom_domain || '—' }}<p v-if="o.custom_domain" class="text-xs text-stone-500">{{ o.custom_domain_status }} {{ o.custom_domain_paid_until ? '· hasta ' + o.custom_domain_paid_until : '' }}</p></td>
              <td class="px-4 py-3 text-right font-semibold">{{ fmtMoney(o.raised, o.currency) }}</td>
              <td class="px-4 py-3 text-stone-500">{{ o.created_at }}</td>
              <td class="px-4 py-3 text-right"><button class="text-sm" :class="o.is_active ? 'text-red-600' : 'text-emerald-700'" @click="toggle(o)">{{ o.is_active ? 'Suspender' : 'Reactivar' }}</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
