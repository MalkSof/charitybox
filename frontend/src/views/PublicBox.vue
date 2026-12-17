<script setup>
import { BASE_DOMAIN } from '../lib/tenant'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, assetUrl } from '../lib/api'
import { fmtMoney, fmtDate } from '../lib/format'
import { applyOrgColor, resolveSlug } from '../lib/publicOrg'
import AdBanner from '../components/AdBanner.vue'
import CoinDrop from '../components/CoinDrop.vue'
import DonorWall from '../components/DonorWall.vue'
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
const customOpen = ref(false)
const customEl = ref(null)
const detailsOpen = ref(false)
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
  customOpen.value = !c.suggested_amounts?.length
}

function pickAmount(a) {
  form.amount = a
  form.custom = ''
  customOpen.value = false
}

async function openCustom() {
  customOpen.value = true
  form.amount = null
  await nextTick()
  customEl.value?.focus()
}

/** Desde las tarjetas de más abajo: elige la alcancía y vuelve a la moneda. */
function chooseAndGoUp(c) {
  selectCampaign(c)
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' })
}

// Si el donante vuelve atrás desde MercadoPago, el navegador puede restaurar la página tal cual quedó.
function onPageShow(e) {
  if (!e.persisted) return
  sending.value = false
  coin.value?.reset()
}
onMounted(() => window.addEventListener('pageshow', onPageShow))
onUnmounted(() => window.removeEventListener('pageshow', onPageShow))

async function submit() {
  if (formEl.value.checkValidity()) return donate()
  coin.value.reset()
  // El campo con error puede estar plegado: hay que mostrarlo para poder señalarlo.
  if (!formEl.value.querySelector('#custom:invalid')) detailsOpen.value = true
  await nextTick()
  formEl.value.reportValidity()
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
    if (errors.value.donor_email || errors.value.donor_name || errors.value.message) detailsOpen.value = true
    sending.value = false
    coin.value?.reset()
  }
}
</script>

<template>
  <NotFound v-if="missing" message="No encontramos esta alcancía." />
  <div v-else-if="!data" class="grid min-h-screen place-items-center text-stone-400">Cargando…</div>
  <div v-else class="min-h-screen">
    <!-- 1. El acto de donar -->
    <header class="hero text-white">
      <div class="mx-auto max-w-xl px-4 pb-10 pt-5 text-center">
        <div class="flex items-center justify-center gap-3">
          <img v-if="data.organization.logo_url" :src="assetUrl(data.organization.logo_url)" alt="" class="h-12 w-12 rounded-xl bg-white object-contain p-1" />
          <h1 class="text-2xl font-extrabold [overflow-wrap:anywhere] sm:text-3xl">{{ data.organization.name }}</h1>
        </div>

        <div v-if="campaigns.length > 1" class="mt-3 flex flex-wrap justify-center gap-2" role="group" aria-label="Elegí la alcancía">
          <button
            v-for="c in campaigns" :key="c.id" type="button" :aria-pressed="selected?.id === c.id" :disabled="sending"
            class="rounded-full px-3.5 py-1.5 text-sm font-semibold transition"
            :class="selected?.id === c.id ? 'bg-white text-stone-900' : 'text-white ring-1 ring-white/50 hover:bg-white/15'"
            @click="selectCampaign(c)"
          >{{ c.title }}</button>
        </div>
        <p v-else-if="selected" class="mt-1 font-medium text-white/90">{{ selected.title }}</p>

        <form v-if="data.organization.accepts_payments || isDemo" ref="formEl" class="mt-4" novalidate @submit.prevent="submit">
          <p class="text-lg font-semibold" aria-live="polite">
            <template v-if="demoDone">¡Así se siente donar! Es una demo: no se cobró nada.</template>
            <template v-else-if="sending && !isDemo">Te llevamos a MercadoPago para completar tu aporte…</template>
            <template v-else-if="finalAmount > 0 || sending">Deslizá la moneda hasta la alcancía</template>
            <template v-else>Elegí un monto para poner tu moneda</template>
          </p>
          <CoinDrop ref="coin" light class="mt-2" :amount="finalAmount" :disabled="sending || finalAmount <= 0" @drop="submit" />

          <div class="mt-5 flex flex-wrap justify-center gap-1.5 sm:gap-2" role="group" aria-label="Elegí el monto">
            <button
              v-for="a in selected?.suggested_amounts || []" :key="a" type="button" :disabled="sending"
              :aria-pressed="!form.custom && form.amount === a" class="amount-chip"
              @click="pickAmount(a)"
            >{{ fmtMoney(a) }}</button>
            <button type="button" class="amount-chip" :aria-pressed="customOpen" :disabled="sending" @click="openCustom">Otro</button>
          </div>
          <div v-if="customOpen" class="relative mx-auto mt-3 max-w-60">
            <label class="sr-only" for="custom">Otro monto</label>
            <span class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-stone-500">$</span>
            <input
              id="custom" ref="customEl" v-model="form.custom" type="number" inputmode="numeric" min="1" placeholder="Monto"
              class="w-full rounded-xl bg-white py-3 pl-9 pr-4 text-lg font-bold text-stone-900 outline-none focus:ring-4 focus:ring-white/40"
            />
          </div>

          <p v-if="error" role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{{ errors.amount?.[0] || error }}</p>

          <button class="mt-4 w-full max-w-sm rounded-2xl bg-white py-3.5 text-lg font-extrabold text-stone-900 shadow-lg transition hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-60" :disabled="sending || finalAmount <= 0">
            {{ sending ? 'Un momento…' : `Donar ${finalAmount > 0 ? fmtMoney(finalAmount) : ''}` }}
          </button>
          <p class="mt-2 text-xs text-white/85">🔒 Pago seguro con <strong>MercadoPago</strong></p>

          <button type="button" class="mt-3 rounded-lg px-3 py-2 text-sm font-semibold underline decoration-white/50 underline-offset-4 hover:decoration-white" :aria-expanded="detailsOpen" aria-controls="detalles" @click="detailsOpen = !detailsOpen">
            {{ detailsOpen ? 'Ocultar mis datos' : 'Agregar mi nombre o una dedicatoria' }}
          </button>
          <div v-show="detailsOpen" id="detalles" class="mt-2 grid gap-3 rounded-2xl bg-white p-4 text-left text-stone-900 shadow-lg">
            <input v-model="form.donor_name" class="input" aria-label="Tu nombre" placeholder="Tu nombre (opcional)" maxlength="120" autocomplete="name" />
            <textarea v-model="form.message" class="input" aria-label="Dedicatoria o mensaje" rows="2" maxlength="500" placeholder="Dedicatoria o mensaje (opcional)" />
            <div>
              <input v-model="form.donor_email" type="email" class="input" aria-label="Tu email" placeholder="Tu email para el comprobante (opcional)" maxlength="190" autocomplete="email" />
              <p v-if="errors.donor_email" class="error">{{ errors.donor_email[0] }}</p>
            </div>
            <label class="flex items-center gap-2 text-sm text-stone-600">
              <input v-model="form.is_anonymous" type="checkbox" class="h-4 w-4 accent-[var(--color-brand)]" />
              Donar de forma anónima
            </label>
          </div>
        </form>
        <p v-else class="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          Esta institución todavía está configurando los pagos online. ¡Volvé pronto!
        </p>
      </div>
    </header>

    <main class="mx-auto max-w-5xl space-y-12 px-4 py-10">
      <!-- 2. Quiénes donaron -->
      <DonorWall :donations="data.recent_donations" :campaigns="campaigns" />

      <!-- 3. Para qué se junta -->
      <section aria-labelledby="causas">
        <h2 id="causas" class="text-center text-2xl font-extrabold text-stone-900 sm:text-3xl">A dónde va tu moneda</h2>
        <p v-if="data.organization.description" class="mx-auto mt-1 max-w-2xl text-center text-stone-500">{{ data.organization.description }}</p>
        <div class="mt-6 grid gap-4" :class="campaigns.length > 1 ? 'sm:grid-cols-2' : 'mx-auto max-w-xl'">
          <article v-for="c in campaigns" :key="c.id" class="card flex flex-col">
            <h3 class="text-lg font-bold text-stone-900">{{ c.title }}</h3>
            <p v-if="c.description" class="mt-1 whitespace-pre-line text-sm text-stone-600">{{ c.description }}</p>
            <div class="mt-auto pt-4"><ProgressBar :raised="c.raised" :goal="c.goal_amount" :donors="c.donors_count" /></div>
            <p v-if="c.ends_at" class="mt-2 text-xs text-stone-500">Cierra el {{ fmtDate(c.ends_at) }}</p>
            <button type="button" class="btn-ghost mt-4" :disabled="sending" :aria-label="`Poner una moneda en ${c.title}`" @click="chooseAndGoUp(c)">Poner una moneda acá</button>
          </article>
        </div>
        <p v-if="!campaigns.length" class="card text-center text-stone-500">Esta institución todavía no abrió alcancías.</p>
      </section>

      <AdBanner :ad="data.ads" />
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

<style scoped>
.hero {
  background:
    radial-gradient(circle at 50% 38%, rgb(255 255 255 / .2), transparent 48%),
    linear-gradient(to bottom, color-mix(in srgb, var(--color-brand) 88%, black), color-mix(in srgb, var(--color-brand) 62%, black));
}
.amount-chip {
  border-radius: .875rem; padding: .625rem .875rem; font-weight: 700; font-size: .9375rem;
  color: #fff; background: rgb(255 255 255 / .14); transition: background .15s, color .15s;
}
.amount-chip:hover { background: rgb(255 255 255 / .26); }
.amount-chip[aria-pressed="true"] { background: #fbbf24; color: #451a03; }
@media (max-width: 639px) { .amount-chip { padding: .625rem .5rem; font-size: .84rem; } }
.hero button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
</style>
