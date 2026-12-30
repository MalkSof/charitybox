<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../../lib/api'
import { fmtDate, fmtMoney } from '../../lib/format'
import { t } from '../../lib/i18n'

const route = useRoute()
const slug = route.params.slug
const st = ref(null)
const domain = ref('')
const error = ref('')
const busy = ref(false)
const checked = ref(false)

async function load() {
  st.value = await api(`/organizations/${slug}/custom-domain`)
  domain.value = st.value.domain || ''
}
onMounted(load)

async function run(fn) {
  error.value = ''
  busy.value = true
  try { await fn() } catch (e) { error.value = e.errors?.domain?.[0] || e.message } finally { busy.value = false }
}
const save = () => run(async () => { st.value = await api(`/organizations/${slug}/custom-domain`, { method: 'PUT', body: { domain: domain.value } }) })
const pay = () => run(async () => { location.assign((await api(`/organizations/${slug}/custom-domain/checkout`, { method: 'POST' })).checkout_url) })
const verify = () => run(async () => { st.value = await api(`/organizations/${slug}/custom-domain/verify`, { method: 'POST' }); checked.value = true })
const remove = () => run(async () => {
  if (!confirm(t('¿Quitar el dominio propio? La alcancía seguirá en tu subdominio gratuito.', 'Remove your custom domain? Your box will stay at its free address.'))) return
  st.value = await api(`/organizations/${slug}/custom-domain`, { method: 'DELETE' })
  domain.value = ''
})

const LABELS = {
  none: t('Sin dominio propio', 'No custom domain'), pending_payment: t('Pendiente de pago', 'Awaiting payment'), pending_dns: t('Pago recibido · falta configurar DNS', 'Paid · DNS not set up yet'),
  active: t('Activo', 'Active'), expired: t('Vencido', 'Expired'),
}
</script>

<template>
  <div v-if="st" class="max-w-2xl space-y-6">
    <div>
      <h1 class="text-2xl font-extrabold">{{ t('Dominio propio', 'Custom domain') }}</h1>
      <p class="text-stone-500">{{ t('Tu alcancía gratis está en', 'Your free box is at') }} <strong>{{ st.subdomain }}</strong>. {{ t('Si querés usar tu propio dominio (ej. donar.tuinstitucion.org), activalo acá.', 'To use your own domain (such as give.yourorganization.org), turn it on here.') }}</p>
    </div>

    <div class="card flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-amber-50 to-white">
      <div>
        <p class="text-sm font-semibold text-amber-800">{{ t('Servicio pago', 'Paid service') }}</p>
        <p class="text-2xl font-extrabold">{{ fmtMoney(st.price, st.currency) }} <span class="text-sm font-normal text-stone-500">/ {{ st.period_months }} {{ t('meses', 'months') }}</span></p>
      </div>
      <span class="rounded-full bg-white px-3 py-1 text-sm ring-1 ring-stone-200">{{ LABELS[st.status] }}</span>
    </div>

    <div class="card space-y-5">
      <div>
        <p class="font-bold">1. {{ t('Elegí el dominio', 'Choose the domain') }}</p>
        <form class="mt-2 flex gap-2" @submit.prevent="save">
          <input v-model="domain" class="input" :placeholder="t('donar.tuinstitucion.org', 'give.yourorganization.org')" maxlength="253" required />
          <button class="btn-ghost shrink-0" :disabled="busy">{{ t('Guardar', 'Save') }}</button>
        </form>
      </div>

      <div v-if="st.domain">
        <p class="font-bold">2. {{ t('Pagá el servicio', 'Pay for the service') }}</p>
        <p v-if="st.paid_until" class="mt-1 text-sm text-emerald-700">{{ t('Pago vigente hasta el', 'Paid until') }} {{ fmtDate(st.paid_until) }}.</p>
        <button class="btn-primary mt-2 !bg-sky-500" :disabled="busy" @click="pay">{{ st.paid_until ? t('Renovar', 'Renew for') : t('Pagar', 'Pay') }} {{ fmtMoney(st.price, st.currency) }} {{ t('con MercadoPago', 'with MercadoPago') }}</button>
      </div>

      <div v-if="st.domain">
        <p class="font-bold">3. {{ t('Configurá el DNS', 'Set up DNS') }}</p>
        <p class="mt-1 text-sm text-stone-600">{{ t('En el proveedor de tu dominio creá este registro:', 'Create this record at your domain provider:') }}</p>
        <div class="mt-2 grid grid-cols-3 gap-2 rounded-xl bg-stone-900 p-3 font-mono text-xs text-stone-100">
          <span class="text-stone-400">{{ t('Tipo', 'Type') }}</span><span class="text-stone-400">{{ t('Nombre', 'Name') }}</span><span class="text-stone-400">{{ t('Valor', 'Value') }}</span>
          <span>CNAME</span><span class="break-all">{{ st.domain }}</span><span class="break-all">{{ st.cname_target }}</span>
        </div>
        <button class="btn-ghost mt-3" :disabled="busy" @click="verify">{{ t('Verificar DNS', 'Check DNS') }}</button>
        <p v-if="checked && !st.verified" class="mt-2 text-sm text-amber-700">{{ t('Todavía no vemos el CNAME. Los cambios de DNS pueden tardar hasta 24 h.', 'We can’t see the CNAME yet. DNS changes can take up to 24 hours.') }}</p>
        <p v-if="st.verified" class="mt-2 text-sm text-emerald-700">✓ {{ t('DNS verificado', 'DNS verified') }}</p>
      </div>

      <p v-if="st.live" class="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">🎉 {{ t('Tu alcancía ya funciona en', 'Your box is now live at') }} <a :href="`https://${st.domain}`" target="_blank" rel="noopener" class="font-bold underline">{{ st.domain }}</a></p>
      <p v-if="error" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
      <button v-if="st.domain" class="text-sm text-red-600 underline" @click="remove">{{ t('Quitar dominio propio', 'Remove custom domain') }}</button>
    </div>
  </div>
</template>
