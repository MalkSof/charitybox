<script setup>
import { BASE_DOMAIN } from '../lib/tenant'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, assetUrl } from '../lib/api'
import { currencyName, currencySymbol, fmtDate, fmtMoney, PROVIDER_NAMES } from '../lib/format'
import { reducedMotion, vReveal } from '../lib/motion'
import { HOME, SIGNUP, t } from '../lib/i18n'
import { applyOrgColor, initialOrg, resolveSlug } from '../lib/publicOrg'
import { logoColors } from '../lib/logoColors'
import AdBanner from '../components/AdBanner.vue'
import { PROMOS, promoUrl } from '../lib/promos'
import CoinDrop from '../components/CoinDrop.vue'
import DonorWall from '../components/DonorWall.vue'
import GoldCoin from '../components/GoldCoin.vue'
import LangSwitch from '../components/LangSwitch.vue'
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
const accents = ref([])
const copied = ref(false)
const customOpen = ref(false)
const customEl = ref(null)
const detailsOpen = ref(false)
const form = reactive({ amount: null, custom: '', donor_name: '', donor_email: '', message: '', is_anonymous: false })

const campaigns = computed(() => data.value?.campaigns || [])
const selected = computed(() => campaigns.value.find((c) => c.id === selectedId.value) || campaigns.value[0])
// Medio de pago elegido. Cada uno cobra en una moneda: en la principal valen los montos de la alcancía.
const methods = computed(() => data.value?.organization.payment_methods || [])
const provider = ref(null)
const method = computed(() => methods.value.find((m) => m.provider === provider.value) || methods.value[0])
const mainCurrency = computed(() => data.value?.organization.currency || 'ARS')
const currency = computed(() => method.value?.currency || mainCurrency.value)
const amounts = computed(() => (currency.value === mainCurrency.value ? selected.value?.suggested_amounts : method.value?.suggested_amounts) || [])
const finalAmount = computed(() => Number(form.custom || form.amount || 0))
// La institución de muestra no cobra: deja probar el gesto de donar sin generar un pago.
const isDemo = computed(() => slug.value === 'demo' && !data.value?.organization.accepts_payments)
const hasDonors = computed(() => !!data.value?.recent_donations.length)
const canDonate = computed(() => data.value?.organization.accepts_payments || isDemo.value)

function show(org) {
  data.value = org
  slug.value = org.organization.slug
  applyOrgColor(org.organization.primary_color)
  logoColors(assetUrl(org.organization.logo_url)).then((c) => (accents.value = c))
  const fromRoute = campaigns.value.find((c) => c.slug === route.params.campaign)
  selectCampaign(fromRoute || campaigns.value[0])
}
const initial = initialOrg(route)
if (initial) show(initial)
else onMounted(async () => {
  try {
    show(await api(`/public/organizations/${encodeURIComponent(await resolveSlug(route))}`))
    document.title = `${data.value.organization.name} | ${t('Alcancía digital', 'Online donation box')}`
  } catch {
    missing.value = true
  }
})

function selectCampaign(c) {
  if (!c) return
  selectedId.value = c.id
  resetAmount()
}

function resetAmount() {
  form.amount = amounts.value[1] ?? amounts.value[0] ?? null
  form.custom = ''
  customOpen.value = !amounts.value.length
}

function pickMethod(m) {
  if (m.provider === method.value.provider) return
  provider.value = m.provider
  error.value = ''
  errors.value = {}
  resetAmount()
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

/** En el celular abre el menú de compartir; en la computadora copia el link. */
async function share() {
  const { name, public_url: url } = data.value.organization
  try {
    if (navigator.share) return await navigator.share({ title: name, text: t(`Alcancía digital de ${name}`, `Donation box for ${name}`), url })
    await navigator.clipboard.writeText(url)
    copied.value = true
    setTimeout(() => (copied.value = false), 2500)
  } catch { /* cerró el menú sin compartir */ }
}

/** Desde más abajo en la página: elige la alcancía y vuelve a la moneda. */
function chooseAndGoUp(c) {
  if (c.id !== selectedId.value) selectCampaign(c)
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })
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
        provider: method.value.provider,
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
  <NotFound v-if="missing" :message="t('No encontramos esta alcancía.', 'We couldn’t find this donation box.')" />
  <div v-else-if="!data" class="grid min-h-screen place-items-center">
    <div role="status"><GoldCoin :size="64" spin aria-hidden="true">$</GoldCoin><span class="sr-only">{{ t('Cargando…', 'Loading…') }}</span></div>
  </div>
  <div v-else class="min-h-screen">
    <!-- 1. El acto de donar -->
    <header class="hero text-center">
      <div class="mx-auto max-w-xl px-4 pb-16 pt-5 sm:pt-7">
        <h1 class="font-display text-3xl font-extrabold leading-tight [overflow-wrap:anywhere] sm:text-[2.75rem]">{{ data.organization.name }}</h1>

        <div v-if="campaigns.length > 1" class="mt-3 flex flex-wrap justify-center gap-2" role="group" :aria-label="t('Elegí la alcancía', 'Choose the box')">
          <button
            v-for="c in campaigns" :key="c.id" type="button" class="pill" :aria-pressed="selected?.id === c.id" :disabled="sending"
            @click="selectCampaign(c)"
          >{{ c.title }}</button>
        </div>
        <p v-else-if="selected" class="mt-1 text-white/85">{{ selected.title }}</p>

        <form v-if="canDonate" ref="formEl" novalidate @submit.prevent="submit">
          <p class="mt-4 text-lg font-semibold" aria-live="polite">
            <template v-if="demoDone">{{ t('¡Así se siente donar! Es una demo: no se cobró nada.', 'That’s what giving feels like! This is a demo: nothing was charged.') }}</template>
            <template v-else-if="sending && !isDemo">{{ t('Te llevamos a', 'Taking you to') }} {{ PROVIDER_NAMES[method.provider] }} {{ t('para completar tu aporte…', 'to complete your gift…') }}</template>
            <template v-else-if="finalAmount > 0 || sending">{{ t('Deslizá la moneda hasta la alcancía', 'Slide the coin into the box') }}</template>
            <template v-else>{{ t('Elegí un monto para poner tu moneda', 'Choose an amount to put in your coin') }}</template>
          </p>
          <CoinDrop ref="coin" class="mt-2" :logo="assetUrl(data.organization.logo_url)" :amount="finalAmount" :currency="currency" :disabled="sending || finalAmount <= 0" @drop="submit" />

          <div v-if="methods.length > 1" class="mt-5 flex flex-wrap justify-center gap-2" role="group" :aria-label="t('Elegí la moneda', 'Choose the currency')">
            <button v-for="m in methods" :key="m.provider" type="button" class="pill first-letter:uppercase" :aria-pressed="method.provider === m.provider" :disabled="sending" @click="pickMethod(m)">
              {{ currencyName(m.currency) }}
            </button>
          </div>
          <div class="mt-5 flex flex-wrap justify-center gap-1.5 sm:gap-2" role="group" :aria-label="t('Elegí el monto', 'Choose the amount')">
            <button
              v-for="a in amounts" :key="a" type="button" class="chip" :disabled="sending"
              :aria-pressed="!form.custom && form.amount === a" @click="pickAmount(a)"
            >{{ fmtMoney(a, currency) }}</button>
            <button type="button" class="chip" :aria-pressed="customOpen" :disabled="sending" @click="openCustom">{{ t('Otro', 'Other') }}</button>
          </div>
          <Transition name="unfold">
            <div v-if="customOpen" class="relative mx-auto mt-3 max-w-60">
              <label class="sr-only" for="custom">{{ t('Otro monto', 'Other amount') }}</label>
              <span class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-stone-500">{{ currencySymbol(currency) }}</span>
              <input
                id="custom" ref="customEl" v-model="form.custom" type="number" inputmode="numeric" min="1" :placeholder="t('Monto', 'Amount')"
                class="w-full rounded-2xl bg-white py-3 pl-9 pr-4 text-lg font-bold text-stone-900 outline-none focus:ring-4 focus:ring-white/40"
              />
            </div>
          </Transition>

          <p v-if="error" role="alert" class="mt-4 rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-700">{{ errors.amount?.[0] || error }}</p>

          <button class="btn-gold mt-5 w-full max-w-sm" :disabled="sending || finalAmount <= 0">
            {{ sending ? t('Un momento…', 'One moment…') : `${t('Donar', 'Give')} ${finalAmount > 0 ? fmtMoney(finalAmount, currency) : ''}` }}
          </button>
          <p class="mt-4 text-sm text-white/85">{{ t('Pago seguro con', 'Secure payment with') }} <strong>{{ PROVIDER_NAMES[method?.provider] || 'MercadoPago' }}</strong></p>
          <p v-if="method?.test" class="mx-auto mt-2 max-w-sm rounded-xl bg-amber-100 p-2 text-sm font-semibold text-amber-900">{{ t('Modo de prueba: no se cobra de verdad.', 'Test mode: nobody is really charged.') }}</p>

          <button type="button" class="mt-2 rounded-lg px-3 py-2 font-semibold underline decoration-white/40 underline-offset-4 transition hover:decoration-white" :aria-expanded="detailsOpen" aria-controls="detalles" @click="detailsOpen = !detailsOpen">
            {{ detailsOpen ? t('Ocultar mis datos', 'Hide my details') : t('Agregar mi nombre o una dedicatoria', 'Add my name or a dedication') }}
          </button>
          <Transition name="unfold">
            <div v-show="detailsOpen" id="detalles" class="mt-2 grid gap-3 rounded-3xl bg-white p-4 text-left text-stone-900 shadow-xl">
              <input v-model="form.donor_name" class="input" :aria-label="t('Tu nombre', 'Your name')" :placeholder="t('Tu nombre (opcional)', 'Your name (optional)')" maxlength="120" autocomplete="name" />
              <textarea v-model="form.message" class="input" :aria-label="t('Dedicatoria o mensaje', 'Dedication or message')" rows="2" maxlength="500" :placeholder="t('Dedicatoria o mensaje (opcional)', 'Dedication or message (optional)')" />
              <div>
                <input v-model="form.donor_email" type="email" class="input" :aria-label="t('Tu email', 'Your email')" :placeholder="t('Tu email para el comprobante (opcional)', 'Your email for the receipt (optional)')" maxlength="190" autocomplete="email" />
                <p v-if="errors.donor_email" class="error">{{ errors.donor_email[0] }}</p>
              </div>
              <label class="flex items-center gap-2 text-sm text-stone-600">
                <input v-model="form.is_anonymous" type="checkbox" class="h-4 w-4 accent-[var(--color-brand)]" />
                {{ t('Donar de forma anónima', 'Give anonymously') }}
              </label>
            </div>
          </Transition>
        </form>

        <template v-else>
          <CoinDrop class="mt-6" disabled :logo="assetUrl(data.organization.logo_url)" />
          <p class="mx-auto mt-6 max-w-sm text-lg font-semibold">{{ t('Muy pronto vas a poder poner tu moneda acá.', 'You’ll be able to put your coin in here very soon.') }}</p>
          <p class="mt-1 text-white/85">{{ t('La institución está terminando de configurar los pagos.', 'The organization is finishing its payment setup.') }}</p>
        </template>
      </div>
    </header>

    <main class="relative -mt-8 rounded-t-[2rem] bg-stone-50">
      <div class="mx-auto flex max-w-5xl flex-col gap-16 px-4 py-12">
        <!-- 2. Para qué se junta -->
        <section v-if="campaigns.length" aria-labelledby="causas">
          <h2 id="causas" v-reveal class="title">{{ t('A dónde va tu moneda', 'Where your coin goes') }}</h2>
          <div v-if="accents.length > 1" class="dots" aria-hidden="true"><i v-for="c in accents" :key="c" :style="{ background: c }" /></div>
          <p v-if="data.organization.description" v-reveal="80" class="mx-auto mt-2 max-w-2xl text-center text-lg text-stone-600">{{ data.organization.description }}</p>
          <div class="mt-7 grid gap-4" :class="campaigns.length > 1 ? 'sm:grid-cols-2' : 'mx-auto max-w-xl'">
            <article v-for="(c, i) in campaigns" :key="c.id" v-reveal="(i % 2) * 100" class="cause">
              <h3 class="font-display text-xl font-bold text-stone-900">{{ c.title }}</h3>
              <p v-if="c.description" class="mt-1 whitespace-pre-line text-stone-600">{{ c.description }}</p>
              <div v-if="c.raised > 0 || c.goal_amount" class="mt-auto pt-5"><ProgressBar :raised="c.raised" :goal="c.goal_amount" :donors="c.donors_count" :currency="mainCurrency" :other="c.raised_other" /></div>
              <p v-if="c.ends_at" class="mt-2 text-sm text-stone-500">{{ t('Cierra el', 'Closes on') }} {{ fmtDate(c.ends_at) }}</p>
              <button v-if="canDonate" type="button" class="btn-ghost mt-5 py-3" :disabled="sending" :aria-label="t(`Poner una moneda en ${c.title}`, `Put a coin in ${c.title}`)" @click="chooseAndGoUp(c)">{{ t('Poner una moneda acá', 'Put a coin in here') }}</button>
            </article>
          </div>
        </section>
        <p v-else class="text-center text-stone-500">{{ t('Esta institución todavía no abrió alcancías.', 'This organization hasn’t opened any boxes yet.') }}</p>

        <!-- 3. Quiénes donaron. Con donantes va primero; sin donantes, primero se cuenta para qué se junta. -->
        <DonorWall v-if="canDonate || hasDonors" :class="{ 'order-first': hasDonors }" :donations="data.recent_donations" :campaigns="campaigns" :can-donate="canDonate" :currency="mainCurrency" @donate="chooseAndGoUp(selected)" />

        <section v-reveal class="share" aria-labelledby="compartir">
          <div>
            <h2 id="compartir" class="font-display text-2xl font-extrabold">{{ t('Sumá a alguien más', 'Bring someone else in') }}</h2>
            <p class="mt-1 text-white/85">{{ t('Pasale esta alcancía a tu familia y a tus amigos.', 'Share this box with your family and friends.') }}</p>
          </div>
          <button type="button" class="btn-gold shrink-0" @click="share"><span aria-live="polite">{{ copied ? t('¡Link copiado!', 'Link copied!') : t('Compartir la alcancía', 'Share the box') }}</span></button>
        </section>

        <AdBanner :ad="data.ads" place="alcancia" />
      </div>
    </main>

    <footer class="border-t border-stone-200 bg-white">
      <div class="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-5 py-6 text-xs text-stone-500 sm:flex-row">
        <p>{{ t('Alcancía digital de', 'Donation box for') }} <strong>{{ data.organization.name }}</strong></p>
        <p>
          {{ t('Hecho con', 'Made with') }} <a :href="`https://${BASE_DOMAIN}${HOME}`" class="font-semibold text-teal-700 hover:underline">CharityBox</a>
          {{ t('por', 'by') }} <a :href="promoUrl(PROMOS.malka, 'footer')" target="_blank" rel="noopener" class="font-semibold text-stone-700 hover:underline">Malka Digital</a>
          · <a :href="promoUrl(PROMOS.parnasa, 'footer')" target="_blank" rel="noopener" class="font-semibold text-sky-700 hover:underline">{{ t('Llevá tu maaser con Parnasá', 'Track your maaser with Parnasá') }}</a>
          · <a :href="`https://${BASE_DOMAIN}${SIGNUP}`" class="hover:underline">{{ t('Creá la tuya gratis', 'Create yours for free') }}</a>
          · <LangSwitch class="hover:underline" />
        </p>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.pill { border-radius: 9999px; padding: .4rem 1rem; font-size: .9375rem; font-weight: 600; box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / .4); transition: background .2s, color .2s, box-shadow .2s; }
.pill:hover { background: rgb(255 255 255 / .14); }
.pill[aria-pressed="true"] { background: #fff; color: #1c1917; box-shadow: none; }
.chip {
  border-radius: 1rem; padding: .7rem .95rem; font-family: var(--font-display); font-weight: 700; font-size: 1rem; white-space: nowrap;
  background: rgb(255 255 255 / .13); box-shadow: inset 0 0 0 1px rgb(255 255 255 / .16); transition: background .2s, color .2s, transform .2s;
}
.chip:hover { background: rgb(255 255 255 / .24); }
.chip:active { transform: scale(.95); }
.chip[aria-pressed="true"] { background: #fff; color: #1c1917; }
@media (max-width: 639px) {
  .chip { padding: .7rem .42rem; font-size: .84rem; }
  .pill { padding: .35rem .8rem; font-size: .875rem; }
}
.hero button:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
.cause {
  display: flex; flex-direction: column; padding: 1.5rem; border-radius: 1.5rem; background: #fff;
  box-shadow: 0 0 0 1px rgb(231 229 228 / .8), 0 14px 30px -20px rgb(28 25 23 / .3);
}
.dots { display: flex; justify-content: center; gap: .5rem; margin-top: .9rem; }
.dots i { width: 12px; height: 12px; border-radius: 9999px; }
.share {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1.25rem; padding: 1.75rem; border-radius: 1.75rem; color: #fff;
  background: radial-gradient(130% 150% at 0% 0%, var(--hero-from), var(--hero-to));
}
@media (max-width: 639px) { .share { justify-content: center; text-align: center; } }
.unfold-enter-active, .unfold-leave-active { transition: opacity .25s, transform .3s cubic-bezier(.2, .9, .3, 1.2); }
.unfold-enter-from, .unfold-leave-to { opacity: 0; transform: translateY(-10px) scale(.98); }
@media (prefers-reduced-motion: reduce) { .unfold-enter-active, .unfold-leave-active { transition: none; } }
</style>
