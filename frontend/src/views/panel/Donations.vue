<script setup>
import { onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api, download } from '../../lib/api'
import { can } from '../../lib/auth'
import { fmtDateTime, fmtMoney, PROVIDER_NAMES, STATUS_LABELS } from '../../lib/format'
import { t } from '../../lib/i18n'

const route = useRoute()
const slug = route.params.slug
const rows = ref([])
const meta = ref({})
const campaigns = ref([])
const f = reactive({ status: '', campaign_id: '', from: '', to: '', q: '', page: 1 })

function qs(extra = {}) {
  const p = new URLSearchParams()
  Object.entries({ ...f, ...extra }).forEach(([k, v]) => v && p.set(k, v))
  return p.toString()
}
async function load() {
  const res = await api(`/organizations/${slug}/donations?${qs()}`)
  rows.value = res.data
  meta.value = res.meta
}
onMounted(async () => {
  load()
  campaigns.value = (await api(`/organizations/${slug}/campaigns`)).data
})
let timer
watch(() => [f.status, f.campaign_id, f.from, f.to, f.q], () => { clearTimeout(timer); timer = setTimeout(() => { f.page = 1; load() }, 300) })

const exportCsv = () => download(`/organizations/${slug}/donations/export?${qs({ page: '' })}`, `${t('donaciones', 'donations')}-${slug}.csv`)
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div><h1 class="text-2xl font-extrabold">{{ t('Donaciones', 'Donations') }}</h1><p class="text-stone-500">{{ meta.total ?? '…' }} {{ t('registros', 'records') }}</p></div>
      <button v-if="can(slug, 'donaciones.exportar')" class="btn-ghost" @click="exportCsv">⬇ {{ t('Exportar CSV', 'Export CSV') }}</button>
    </div>

    <div class="card grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <input v-model="f.q" class="input lg:col-span-2" :placeholder="t('Buscar donante o email', 'Search donor or email')" maxlength="100" />
      <select v-model="f.status" class="input">
        <option value="">{{ t('Todos los estados', 'All statuses') }}</option>
        <option v-for="(v, k) in STATUS_LABELS" :key="k" :value="k">{{ v[0] }}</option>
      </select>
      <select v-model="f.campaign_id" class="input">
        <option value="">{{ t('Todas las alcancías', 'All boxes') }}</option>
        <option v-for="c in campaigns" :key="c.id" :value="c.id">{{ c.title }}</option>
      </select>
      <div class="flex gap-2"><input v-model="f.from" type="date" class="input" /><input v-model="f.to" type="date" class="input" /></div>
    </div>

    <div class="card overflow-x-auto !p-0">
      <table class="w-full min-w-[720px] text-sm">
        <thead class="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
          <tr><th class="px-4 py-3">{{ t('Fecha', 'Date') }}</th><th class="px-4 py-3">{{ t('Donante', 'Donor') }}</th><th class="px-4 py-3">{{ t('Alcancía', 'Box') }}</th><th class="px-4 py-3">{{ t('Mensaje', 'Message') }}</th><th class="px-4 py-3">{{ t('Estado', 'Status') }}</th><th class="px-4 py-3 text-right">{{ t('Monto', 'Amount') }}</th></tr>
        </thead>
        <tbody class="divide-y divide-stone-100">
          <tr v-for="r in rows" :key="r.uuid">
            <td class="whitespace-nowrap px-4 py-3 text-stone-500">{{ fmtDateTime(r.paid_at || r.created_at) }}</td>
            <td class="px-4 py-3"><p class="font-medium">{{ r.donor_name || '—' }} <span v-if="r.is_anonymous" class="text-xs text-stone-400">{{ t('(anónimo)', '(anonymous)') }}</span></p><p class="text-xs text-stone-500">{{ r.donor_email }}</p></td>
            <td class="px-4 py-3">{{ r.campaign || 'General' }}</td>
            <td class="max-w-[220px] truncate px-4 py-3 text-stone-500">{{ r.message }}</td>
            <td class="px-4 py-3"><span class="rounded-full px-2 py-0.5 text-xs" :class="STATUS_LABELS[r.status]?.[1]">{{ STATUS_LABELS[r.status]?.[0] }}</span></td>
            <td class="px-4 py-3 text-right font-semibold">{{ fmtMoney(r.amount, r.currency) }}<p class="text-xs font-normal text-stone-500">{{ PROVIDER_NAMES[r.provider] }}</p></td>
          </tr>
          <tr v-if="!rows.length"><td colspan="6" class="px-4 py-8 text-center text-stone-500">{{ t('No hay donaciones con esos filtros.', 'No donations match these filters.') }}</td></tr>
        </tbody>
      </table>
    </div>

    <div v-if="meta.last_page > 1" class="flex items-center justify-center gap-3">
      <button class="btn-ghost" :disabled="f.page <= 1" @click="f.page--; load()">←</button>
      <span class="text-sm text-stone-500">{{ meta.current_page }} / {{ meta.last_page }}</span>
      <button class="btn-ghost" :disabled="f.page >= meta.last_page" @click="f.page++; load()">→</button>
    </div>
  </div>
</template>
