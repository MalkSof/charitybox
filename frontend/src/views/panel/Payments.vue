<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../../lib/api'
import { fmtDate } from '../../lib/format'
import { t } from '../../lib/i18n'
import StripeCard from '../../components/StripeCard.vue'

const route = useRoute()
const slug = route.params.slug
const st = ref(null)
const manual = reactive({ access_token: '', public_key: '' })
const showManual = ref(false)
const error = ref('')
const busy = ref(false)
const welcome = route.query.bienvenida
const result = route.query.mp

async function load() { st.value = await api(`/organizations/${slug}/mercadopago`) }
onMounted(load)

async function connect() {
  busy.value = true
  try {
    const { url } = await api(`/organizations/${slug}/mercadopago/connect-url`, { method: 'POST' })
    location.assign(url)
  } catch (e) { error.value = e.message; busy.value = false }
}
async function saveManual() {
  error.value = ''
  busy.value = true
  try {
    await api(`/organizations/${slug}/mercadopago/token`, { method: 'POST', body: { access_token: manual.access_token.trim(), public_key: manual.public_key.trim() || null } })
    manual.access_token = ''
    showManual.value = false
    load()
  } catch (e) { error.value = e.errors?.access_token?.[0] || e.message } finally { busy.value = false }
}
async function disconnect() {
  if (!confirm(t('¿Desconectar MercadoPago? La alcancía dejará de recibir donaciones en pesos.', 'Disconnect MercadoPago? Your box will stop receiving donations in pesos.'))) return
  await api(`/organizations/${slug}/mercadopago`, { method: 'DELETE' })
  load()
}
</script>

<template>
  <div class="max-w-2xl space-y-6">
    <div v-if="welcome" class="rounded-2xl bg-teal-50 p-4 text-teal-900 ring-1 ring-teal-200">
      <p class="font-bold">{{ t('¡Tu alcancía ya está creada! 🎉', 'Your box is ready! 🎉') }}</p>
      <p class="text-sm">{{ t('Último paso:', 'Last step:') }} {{ !st ? t('conectá tu cuenta', 'connect your account') : st.allowed ? t('conectá tu MercadoPago', 'connect MercadoPago') : t('conectá tu cuenta de Stripe', 'connect your Stripe account') }} {{ t('para recibir las donaciones directo ahí.', 'to receive donations straight into it.') }}</p>
    </div>
    <p v-if="result === 'ok'" class="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{{ t('MercadoPago quedó conectado.', 'MercadoPago is connected.') }}</p>
    <p v-else-if="result" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ t('No se pudo conectar MercadoPago. Probá de nuevo.', 'We couldn’t connect MercadoPago. Please try again.') }}</p>

    <div><h1 class="text-2xl font-extrabold">{{ t('Cobros', 'Payments') }}</h1><p class="text-stone-500">{{ t('Las donaciones se acreditan directamente en la cuenta de la institución.', 'Donations are paid straight into your organization’s account.') }}<template v-if="st?.allowed"> {{ t('Podés usar MercadoPago, Stripe o los dos: el donante elige.', 'You can use MercadoPago, Stripe or both: the donor chooses.') }}</template></p></div>

    <div v-if="st?.allowed" class="card space-y-4">
      <div class="flex items-center gap-3">
        <div class="grid h-12 w-12 place-items-center rounded-xl bg-sky-100 text-xl">💳</div>
        <div>
          <h2 class="font-bold">MercadoPago</h2>
          <p v-if="!st.connected" class="text-sm text-stone-500">{{ t('Para donantes de Argentina, en pesos.', 'For donors in Argentina, in pesos.') }}</p>
          <p v-else class="text-sm text-stone-500">{{ t('Conectado desde el', 'Connected since') }} {{ fmtDate(st.connected_at) }} · {{ st.method === 'oauth' ? t('Conexión automática', 'Automatic connection') : 'Access Token' + (st.account_id ? t(' · cuenta ', ' · account ') + st.account_id : '') }}</p>
        </div>
      </div>

      <template v-if="!st.connected">
        <button v-if="st.oauth_available" class="btn-primary w-full !bg-sky-500 py-3" :disabled="busy" @click="connect">{{ t('Conectar con MercadoPago', 'Connect with MercadoPago') }}</button>
        <button class="text-sm font-semibold text-stone-600 underline" @click="showManual = !showManual">
          {{ st.oauth_available ? t('Prefiero cargar mis credenciales a mano', 'I’d rather enter my credentials by hand') : t('Cargar credenciales de MercadoPago', 'Enter MercadoPago credentials') }}
        </button>
        <form v-if="showManual || !st.oauth_available" class="space-y-3 rounded-xl bg-stone-50 p-4" @submit.prevent="saveManual">
          <p class="text-sm text-stone-600">
            {{ t('Entrá a', 'Go to') }} <strong>mercadopago.com.ar/developers → Tus integraciones → Credenciales de producción</strong> {{ t('y copiá el Access Token.', 'and copy the Access Token.') }}
          </p>
          <input v-model="manual.access_token" class="input font-mono" placeholder="APP_USR-…" required autocomplete="off" />
          <input v-model="manual.public_key" class="input font-mono" :placeholder="t('Public key (opcional)', 'Public key (optional)')" autocomplete="off" />
          <button class="btn-primary" :disabled="busy">{{ t('Guardar y verificar', 'Save and check') }}</button>
        </form>
      </template>
      <button v-else class="btn-danger" @click="disconnect">{{ t('Desconectar', 'Disconnect') }}</button>
      <p v-if="error" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
      <p class="text-xs text-stone-500">{{ t('Las credenciales se guardan cifradas. CharityBox no cobra comisión: solo aplica la de MercadoPago.', 'Your credentials are stored encrypted. CharityBox takes no fee: only MercadoPago’s applies.') }}</p>
    </div>
    <StripeCard v-if="st" :slug="slug" />
  </div>
</template>
