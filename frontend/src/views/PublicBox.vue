<script setup>
import { BASE_DOMAIN } from '../lib/tenant'
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, assetUrl } from '../lib/api'
import { fmtMoney, fmtDate } from '../lib/format'
import { applyOrgColor, resolveSlug } from '../lib/publicOrg'
import AdBanner from '../components/AdBanner.vue'
import CoinDrop from '../components/CoinDrop.vue'
import ProgressBar from '../components/ProgressBar.vue'
import NotFound from './NotFound.vue'

const route = useRoute()
const data = ref(null)
const missing = ref(false)
const slug = ref(null)
const selectedId = ref(null)
const sending = ref(false)
const error = ref('')
const errors = ref({})
const formEl = ref(null)
const coin = ref(null)
const demoDone = ref(false)
const form = reactive({ amount: null, custom: '', donor_name: '', donor_email: '', message: '', is_anonymous: false })

const campaigns = computed(() => data.value?.campaigns || [])
const selected = computed(() => campaigns.value.find((c) => c.id === selectedId.value) || campaigns.value[0])
const finalAmount = computed(() => Number(form.custom || form.amount || 0))
// La institución de muestra no cobra: deja probar el gesto de donar sin generar un pago.
const isDemo = computed(() => slug.value === 'demo' && !data.value?.organization.accepts_payments)

onMounted(async () => {
  try {
    slug.value = await resolveSlug(route)
    data.value = await api(`/public/organizations/${encodeURIComponent(slug.value)}`)
    applyOrgColor(data.value.organization.primary_color)
    document.title = `${data.value.organization.name} · Alcancía digital`
    const fromRoute = campaigns.value.find((c) => c.slug === route.params.campaign)
    selectCampaign(fromRoute || campaigns.value[0])
  } catch {
    missing.value = true
  }
})

function selectCampaign(c) {
  if (!c) return
  selectedId.value = c.id
  form.amount = c.suggested_amounts?.[1] ?? c.suggested_amounts?.[0] ?? null
  form.custom = ''
}

// Si el donante vuelve atrás desde MercadoPago, el navegador puede restaurar la página tal cual quedó.
function onPageShow(e) {
  if (!e.persisted) return
  sending.value = false
  coin.value?.reset()
}
onMounted(() => window.addEventListener('pageshow', onPageShow))
onUnmounted(() => window.removeEventListener('pageshow', onPageShow))

function onCoinDrop() {
  if (formEl.value.reportValidity()) donate()
  else coin.value.reset()
}

function thanksUrl() {
  const base = route.params.slug ? `/i/${slug.value}/gracias` : '/gracias'
  return `${location.origin}${base}`
}

async function donate() {
  if (sending.value || finalAmount.value <= 0) return
  demoDone.value = false
  error.value = ''
  errors.value = {}
  sending.value = true
  const dropped = coin.value.play()
  if (isDemo.value) {
    await dropped
    demoDone.value = true
    setTimeout(() => {
      sending.value = false
      coin.value?.reset()
    }, 1800)
    return
  }
  try {
    const res = await api(`/public/organizations/${encodeURIComponent(slug.value)}/donations`, {
      method: 'POST',
      body: {
        campaign_id: selected.value?.id,
        amount: finalAmount.value,
        donor_name: form.donor_name || null,
        donor_email: form.donor_email || null,
        message: form.message || null,
        is_anonymous: form.is_anonymous,
        return_url: thanksUrl(),
      },
    })
    await dropped
    location.assign(res.checkout_url)
  } catch (e) {
    await dropped
    error.value = e.message
    errors.value = e.errors || {}
    sending.value = false
    coin.value?.reset()
  }
}
</script>

<template>
  <NotFound v-if="missing" message="No encontramos esta alcancía." />
  <div v-else-if="!data" class="grid min-h-screen place-items-center text-stone-400">Cargando…</div>
  <div v-else class="min-h-screen">
    <!-- Encabezado de la institución -->
    <header class="relative overflow-hidden bg-brand text-white">
      <div class="absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(255,255,255,.25),transparent_55%)]" />
      <div class="relative mx-auto flex max-w-5xl flex-col items-center gap-4 px-5 pb-20 pt-10 text-center sm:flex-row sm:text-left">
        <img v-if="data.organization.logo_url" :src="assetUrl(data.organization.logo_url)" alt="" class="h-20 w-20 rounded-2xl bg-white object-contain p-1.5 shadow-lg" />
        <div v-else class="grid h-20 w-20 place-items-center rounded-2xl bg-white/20 text-3xl font-black shadow-lg">{{ data.organization.name[0] }}</div>
        <div>
          <p class="text-xs font-semibold uppercase tracking-widest text-white/80">Alcancía digital</p>
          <h1 class="text-3xl font-extrabold sm:text-4xl">{{ data.organization.name }}</h1>
          <p v-if="data.organization.description" class="mt-2 max-w-2xl text-white/90">{{ data.organization.description }}</p>
        </div>
      </div>
    </header>

    <main class="relative mx-auto -mt-12 grid max-w-5xl gap-6 px-4 pb-10 lg:grid-cols-[1fr_380px]">
      <!-- Alcancías -->
      <section class="space-y-4">
        <button
          v-for="c in campaigns" :key="c.id" type="button" @click="selectCampaign(c)"
          class="card block w-full text-left transition hover:shadow-md"
          :class="selected?.id === c.id ? 'ring-2 !ring-brand' : ''"
        >
          <div class="flex items-start justify-between gap-3">
            <h2 class="text-lg font-bold text-stone-900">{{ c.title }}</h2>
            <span v-if="selected?.id === c.id" class="rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-white">Elegida</span>
          </div>
          <p v-if="c.description" class="mt-1 whitespace-pre-line text-sm text-stone-600">{{ c.description }}</p>
          <div class="mt-4"><ProgressBar :raised="c.raised" :goal="c.goal_amount" :donors="c.donors_count" /></div>
          <p v-if="c.ends_at" class="mt-2 text-xs text-stone-500">Cierra el {{ fmtDate(c.ends_at) }}</p>
        </button>
        <p v-if="!campaigns.length" class="card text-center text-stone-500">Esta institución todavía no abrió alcancías.</p>

        <AdBanner :ad="data.ads" />

        <div v-if="data.recent_donations.length" class="card">
          <h3 class="font-bold text-stone-900">Últimos aportes</h3>
          <ul class="mt-3 divide-y divide-stone-100">
            <li v-for="(d, i) in data.recent_donations" :key="i" class="flex items-start justify-between gap-3 py-2.5 text-sm">
              <div class="min-w-0">
                <p class="font-medium text-stone-800">{{ d.name }}</p>
                <p v-if="d.message" class="truncate text-stone-500">“{{ d.message }}”</p>
              </div>
              <span class="shrink-0 font-semibold text-stone-700">{{ fmtMoney(d.amount) }}</span>
            </li>
          </ul>
        </div>
      </section>

      <!-- Formulario de aporte -->
      <aside class="lg:sticky lg:top-6 lg:self-start">
        <form ref="formEl" class="card space-y-4" @submit.prevent="donate">
          <div>
            <p class="text-xs font-semibold uppercase tracking-wide text-stone-500">Tu aporte para</p>
            <p class="text-lg font-bold text-stone-900">{{ selected?.title || data.organization.name }}</p>
          </div>

          <template v-if="data.organization.accepts_payments || isDemo">
            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="a in selected?.suggested_amounts || []" :key="a" type="button"
                class="rounded-xl py-3 text-sm font-bold ring-1 transition"
                :class="!form.custom && form.amount === a ? 'bg-brand text-white ring-brand' : 'bg-white text-stone-700 ring-stone-200 hover:ring-brand'"
                @click="form.amount = a; form.custom = ''"
              >{{ fmtMoney(a) }}</button>
            </div>
            <div>
              <label class="label" for="custom">Otro monto</label>
              <div class="relative">
                <span class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400">$</span>
                <input id="custom" v-model="form.custom" type="number" inputmode="numeric" min="1" class="input pl-7" placeholder="Ingresá un monto" />
              </div>
              <p v-if="errors.amount" class="error">{{ errors.amount[0] }}</p>
            </div>
            <div class="grid gap-3">
              <input v-model="form.donor_name" class="input" placeholder="Tu nombre (opcional)" maxlength="120" autocomplete="name" />
              <input v-model="form.donor_email" type="email" class="input" placeholder="Tu email para el comprobante (opcional)" maxlength="190" autocomplete="email" />
              <p v-if="errors.donor_email" class="error">{{ errors.donor_email[0] }}</p>
              <textarea v-model="form.message" class="input" rows="2" maxlength="500" placeholder="Dedicatoria o mensaje (opcional)" />
              <label class="flex items-center gap-2 text-sm text-stone-600">
                <input v-model="form.is_anonymous" type="checkbox" class="h-4 w-4 accent-[var(--org-color)]" />
                Donar de forma anónima
              </label>
            </div>
            <p v-if="error" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
            <div>
              <p class="text-center text-sm font-medium text-stone-600" aria-live="polite">
                <template v-if="demoDone">¡Así se siente donar! Es una demo: no se cobró nada.</template>
                <template v-else-if="sending && !isDemo">Te llevamos a MercadoPago para completar tu aporte…</template>
                <template v-else-if="finalAmount > 0">Deslizá la moneda hasta la alcancía</template>
                <template v-else>Elegí un monto para poner tu moneda</template>
              </p>
              <CoinDrop ref="coin" class="mt-2" :amount="finalAmount" :disabled="sending || finalAmount <= 0" @drop="onCoinDrop" />
            </div>
            <button class="btn-primary w-full py-3.5 text-base" :disabled="sending || finalAmount <= 0">
              {{ sending ? 'Un momento…' : `Donar ${finalAmount > 0 ? fmtMoney(finalAmount) : ''}` }}
            </button>
            <p class="flex items-center justify-center gap-1.5 text-xs text-stone-500">
              🔒 Pago seguro con <strong class="text-sky-600">MercadoPago</strong>
            </p>
          </template>
          <p v-else class="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            Esta institución todavía está configurando los pagos online. ¡Volvé pronto!
          </p>
        </form>
      </aside>
    </main>

    <footer class="border-t border-stone-200 bg-white">
      <div class="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-5 py-6 text-xs text-stone-500 sm:flex-row">
        <p>Alcancía digital de <strong>{{ data.organization.name }}</strong></p>
        <p>
          Hecho con <a :href="`https://${BASE_DOMAIN}`" class="font-semibold text-teal-700 hover:underline">CharityBox</a>
          por <a :href="data.ads?.url" target="_blank" rel="noopener" class="font-semibold text-stone-700 hover:underline">Malka Digital</a>
          · <a :href="`https://${BASE_DOMAIN}/registro`" class="hover:underline">Creá la tuya gratis</a>
        </p>
      </div>
    </footer>
  </div>
</template>
