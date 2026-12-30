<script setup>
import { onMounted, reactive, ref } from 'vue'
import { api } from '../lib/api'
import { currencyName, fmtDate } from '../lib/format'
import { t } from '../lib/i18n'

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
  if (!confirm(t('¿Desconectar Stripe? La alcancía dejará de recibir donaciones con tarjeta internacional.', 'Disconnect Stripe? Your box will stop receiving donations by card.'))) return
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
        <p v-if="st.connected" class="text-sm text-stone-500">{{ t('Conectado desde el', 'Connected since') }} {{ fmtDate(st.connected_at) }} · {{ t('cobra en', 'paid in') }} {{ currencyName(st.currency) }}</p>
        <p v-else class="text-sm text-stone-500">{{ t('Tarjetas de todo el mundo, en la cuenta de Stripe de la institución.', 'Cards from all over the world, paid into your organization’s Stripe account.') }}</p>
      </div>
    </div>

    <template v-if="st.connected">
      <p v-if="!st.livemode" class="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        <strong>{{ t('Modo de prueba:', 'Test mode:') }}</strong> {{ t('nadie paga de verdad. Para recibir donaciones, desconectá y cargá la clave que empieza con rk_live_. Las donaciones de prueba dejan de contar.', 'nobody is really charged. To receive donations, disconnect and enter the key that starts with rk_live_. Test donations will stop counting.') }}
      </p>
      <button class="btn-danger" @click="disconnect">{{ t('Desconectar', 'Disconnect') }}</button>
    </template>
    <template v-else>
      <p v-if="!st.country_supported" class="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        {{ st.country === 'AR' ? t('Stripe no abre cuentas en Argentina.', 'Stripe doesn’t open accounts in Argentina.') : t('Stripe no abre cuentas en todos los países, y puede que en el tuyo no.', 'Stripe doesn’t open accounts in every country, and may not in yours.') }} {{ t('Sirve si la institución ya tiene una cuenta a nombre de una entidad en otro país, por ejemplo Estados Unidos.', 'It works if your organization already has an account under an entity in another country, such as the United States.') }}
        <a href="https://stripe.com/global" target="_blank" rel="noopener" class="font-semibold underline">{{ t('Ver países', 'See countries') }}</a>
      </p>
      <form class="space-y-3 rounded-xl bg-stone-50 p-4" @submit.prevent="save">
        <ol class="list-decimal space-y-1 pl-5 text-sm text-stone-600">
          <li>{{ t('En Stripe abrí', 'In Stripe, open') }} <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener" class="font-semibold text-teal-700 underline">{{ t('Claves de API', 'API keys') }}</a> {{ t('y elegí', 'and choose') }} <strong>Create secret key</strong>.</li>
          <li>{{ t('Elegí permisos personalizados y poné en', 'Choose custom permissions and set only these two to') }} <strong>Write</strong>{{ t(' solo estos dos:', ':') }} <strong>Checkout Sessions</strong> {{ t('y', 'and') }} <strong>Webhook Endpoints</strong>.</li>
          <li>{{ t('Copiá la clave, que empieza con', 'Copy the key, which starts with') }} <strong>rk_live_</strong>{{ t(', y pegala acá.', ', and paste it here.') }}</li>
        </ol>
        <div>
          <label class="label" for="stripe-key">{{ t('Clave de Stripe', 'Stripe key') }}</label>
          <input id="stripe-key" v-model="form.secret_key" type="password" class="input font-mono" placeholder="rk_live_…" required autocomplete="off" />
        </div>
        <div>
          <label class="label" for="stripe-currency">{{ t('Moneda de las donaciones', 'Donation currency') }}</label>
          <select id="stripe-currency" v-model="form.currency" class="input"><option v-for="c in st.currencies" :key="c" :value="c">{{ currencyName(c) }} ({{ c }})</option></select>
        </div>
        <button class="btn-primary" :disabled="busy">{{ busy ? t('Verificando con Stripe…', 'Checking with Stripe…') : t('Guardar y verificar', 'Save and check') }}</button>
      </form>
    </template>
    <p v-if="error" role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
    <p class="text-xs text-stone-500">{{ t('La clave se guarda cifrada y solo sirve para cobrar donaciones. CharityBox no cobra comisión: solo aplica la de Stripe.', 'Your key is stored encrypted and can only be used to collect donations. CharityBox takes no fee: only Stripe’s applies.') }}</p>
  </section>
</template>
