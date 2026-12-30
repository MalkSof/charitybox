<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../../lib/api'
import { fmtDate } from '../../lib/format'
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
  if (!confirm('¿Desconectar MercadoPago? La alcancía dejará de recibir donaciones en pesos.')) return
  await api(`/organizations/${slug}/mercadopago`, { method: 'DELETE' })
  load()
}
</script>

<template>
  <div class="max-w-2xl space-y-6">
    <div v-if="welcome" class="rounded-2xl bg-teal-50 p-4 text-teal-900 ring-1 ring-teal-200">
      <p class="font-bold">¡Tu alcancía ya está creada! 🎉</p>
      <p class="text-sm">Último paso: {{ !st ? 'conectá tu cuenta' : st.allowed ? 'conectá tu MercadoPago' : 'conectá tu cuenta de Stripe' }} para recibir las donaciones directo ahí.</p>
    </div>
    <p v-if="result === 'ok'" class="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">MercadoPago quedó conectado.</p>
    <p v-else-if="result" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">No se pudo conectar MercadoPago. Probá de nuevo.</p>

    <div><h1 class="text-2xl font-extrabold">Cobros</h1><p class="text-stone-500">Las donaciones se acreditan directamente en la cuenta de la institución.<template v-if="st?.allowed"> Podés usar MercadoPago, Stripe o los dos: el donante elige.</template></p></div>

    <div v-if="st?.allowed" class="card space-y-4">
      <div class="flex items-center gap-3">
        <div class="grid h-12 w-12 place-items-center rounded-xl bg-sky-100 text-xl">💳</div>
        <div>
          <h2 class="font-bold">MercadoPago</h2>
          <p v-if="!st.connected" class="text-sm text-stone-500">Para donantes de Argentina, en pesos.</p>
          <p v-else class="text-sm text-stone-500">Conectado desde el {{ fmtDate(st.connected_at) }} · {{ st.method === 'oauth' ? 'Conexión automática' : 'Access Token' + (st.account_id ? ' · cuenta ' + st.account_id : '') }}</p>
        </div>
      </div>

      <template v-if="!st.connected">
        <button v-if="st.oauth_available" class="btn-primary w-full !bg-sky-500 py-3" :disabled="busy" @click="connect">Conectar con MercadoPago</button>
        <button class="text-sm font-semibold text-stone-600 underline" @click="showManual = !showManual">
          {{ st.oauth_available ? 'Prefiero cargar mis credenciales a mano' : 'Cargar credenciales de MercadoPago' }}
        </button>
        <form v-if="showManual || !st.oauth_available" class="space-y-3 rounded-xl bg-stone-50 p-4" @submit.prevent="saveManual">
          <p class="text-sm text-stone-600">
            Entrá a <strong>mercadopago.com.ar/developers → Tus integraciones → Credenciales de producción</strong> y copiá el Access Token.
          </p>
          <input v-model="manual.access_token" class="input font-mono" placeholder="APP_USR-…" required autocomplete="off" />
          <input v-model="manual.public_key" class="input font-mono" placeholder="Public key (opcional)" autocomplete="off" />
          <button class="btn-primary" :disabled="busy">Guardar y verificar</button>
        </form>
      </template>
      <button v-else class="btn-danger" @click="disconnect">Desconectar</button>
      <p v-if="error" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
      <p class="text-xs text-stone-500">Las credenciales se guardan cifradas. CharityBox no cobra comisión: solo aplica la de MercadoPago.</p>
    </div>
    <StripeCard v-if="st" :slug="slug" />
  </div>
</template>
