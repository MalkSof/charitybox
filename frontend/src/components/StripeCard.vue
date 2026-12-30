<script setup>
import { onMounted, reactive, ref } from 'vue'
import { api } from '../lib/api'
import { currencyName, fmtDate } from '../lib/format'

const props = defineProps({ slug: { type: String, required: true } })
const st = ref(null)
const form = reactive({ secret_key: '', currency: '' })
const error = ref('')
const busy = ref(false)

async function load() {
  st.value = await api(`/organizations/${props.slug}/stripe`)
  form.currency = st.value.currency
}
onMounted(load)

async function save() {
  error.value = ''
  busy.value = true
  try {
    await api(`/organizations/${props.slug}/stripe`, { method: 'POST', body: { secret_key: form.secret_key.trim(), currency: form.currency } })
    form.secret_key = ''
    await load()
  } catch (e) { error.value = e.message } finally { busy.value = false }
}
async function disconnect() {
  if (!confirm('¿Desconectar Stripe? La alcancía dejará de recibir donaciones con tarjeta internacional.')) return
  await api(`/organizations/${props.slug}/stripe`, { method: 'DELETE' })
  load()
}
</script>

<template>
  <section v-if="st" class="card space-y-4" aria-labelledby="stripe">
    <div class="flex items-center gap-3">
      <div class="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-indigo-100 text-xl" aria-hidden="true">🌎</div>
      <div>
        <h2 id="stripe" class="font-bold">Stripe</h2>
        <p v-if="st.connected" class="text-sm text-stone-500">Conectado desde el {{ fmtDate(st.connected_at) }} · cobra en {{ currencyName(st.currency) }}</p>
        <p v-else class="text-sm text-stone-500">Tarjetas de todo el mundo, en la cuenta de Stripe de la institución.</p>
      </div>
    </div>

    <template v-if="st.connected">
      <p v-if="!st.livemode" class="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        <strong>Modo de prueba:</strong> nadie paga de verdad. Para recibir donaciones, desconectá y cargá la clave que empieza con rk_live_. Las donaciones de prueba dejan de contar.
      </p>
      <button class="btn-danger" @click="disconnect">Desconectar</button>
    </template>
    <template v-else>
      <p v-if="!st.country_supported" class="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        Stripe no abre cuentas {{ st.country === 'AR' ? 'en Argentina' : 'en todos los países, y puede que en el tuyo no' }}. Sirve si la institución ya tiene una cuenta a nombre de una entidad en otro país, por ejemplo Estados Unidos.
        <a href="https://stripe.com/global" target="_blank" rel="noopener" class="font-semibold underline">Ver países</a>
      </p>
      <form class="space-y-3 rounded-xl bg-stone-50 p-4" @submit.prevent="save">
        <ol class="list-decimal space-y-1 pl-5 text-sm text-stone-600">
          <li>En Stripe abrí <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener" class="font-semibold text-teal-700 underline">Claves de API</a> y elegí <strong>Create secret key</strong>.</li>
          <li>Elegí permisos personalizados y poné en <strong>Write</strong> solo estos dos: <strong>Checkout Sessions</strong> y <strong>Webhook Endpoints</strong>.</li>
          <li>Copiá la clave, que empieza con <strong>rk_live_</strong>, y pegala acá.</li>
        </ol>
        <div>
          <label class="label" for="stripe-key">Clave de Stripe</label>
          <input id="stripe-key" v-model="form.secret_key" type="password" class="input font-mono" placeholder="rk_live_…" required autocomplete="off" />
        </div>
        <div>
          <label class="label" for="stripe-currency">Moneda de las donaciones</label>
          <select id="stripe-currency" v-model="form.currency" class="input"><option v-for="c in st.currencies" :key="c" :value="c">{{ currencyName(c) }} ({{ c }})</option></select>
        </div>
        <button class="btn-primary" :disabled="busy">{{ busy ? 'Verificando con Stripe…' : 'Guardar y verificar' }}</button>
      </form>
    </template>
    <p v-if="error" role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
    <p class="text-xs text-stone-500">La clave se guarda cifrada y solo sirve para cobrar donaciones. CharityBox no cobra comisión: solo aplica la de Stripe.</p>
  </section>
</template>
