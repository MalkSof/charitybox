<script setup>
import { PROMOS, promoUrl } from '../lib/promos'
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, assetUrl } from '../lib/api'
import { fmtMoney, PROVIDER_NAMES } from '../lib/format'
import { t } from '../lib/i18n'
import { applyOrgColor } from '../lib/publicOrg'
import CoinDrop from '../components/CoinDrop.vue'
import GoldCoin from '../components/GoldCoin.vue'

const route = useRoute()
const info = ref(null)
let timer = null
let tries = 0

async function check() {
  const uuid = route.query.donacion
  if (!uuid || !/^[0-9a-f-]{36}$/i.test(uuid)) return
  try {
    const res = await api(`/public/donations/${uuid}`)
    applyOrgColor(res.primary_color)
    info.value = res
  } catch { /* ignore */ }
  // La confirmación del pago puede tardar unos segundos.
  if (info.value?.status !== 'approved' && ++tries < 10) timer = setTimeout(check, 3000)
}

onMounted(check)
onUnmounted(() => clearTimeout(timer))
const back = route.params.slug ? `/i/${route.params.slug}` : '/'
</script>

<template>
  <main class="hero grid min-h-screen place-items-center px-5 py-8 text-center">
    <div class="w-full max-w-lg">
      <template v-if="info?.status === 'approved'">
        <CoinDrop celebrate :amount="info.amount" :currency="info.currency" :logo="assetUrl(info.logo_url)" />
        <h1 class="mt-6 font-display text-4xl font-extrabold sm:text-5xl">{{ t('¡Gracias por tu aporte!', 'Thank you for your gift!') }}</h1>
        <p class="mt-3 text-lg text-white/90">{{ t('Recibimos', 'We received') }} {{ fmtMoney(info.amount, info.currency) }} {{ t('para', 'for') }} {{ info.organization }}.</p>
        <p v-if="info.thank_you_message" class="mx-auto mt-4 max-w-md font-display text-xl font-medium [overflow-wrap:anywhere]">“{{ info.thank_you_message }}”</p>
        <a :href="promoUrl(PROMOS.parnasa, 'gracias')" target="_blank" rel="noopener sponsored" class="parnasa mt-8 block rounded-2xl p-5 text-left">
          <span class="text-[10px] font-semibold uppercase tracking-widest opacity-75">{{ t('Publicidad', 'Ad') }} · Parnasá</span>
          <span class="mt-1 block font-display text-lg font-bold">{{ t('¿Llevás la cuenta de tu maaser?', 'Do you keep track of your maaser?') }}</span>
          <span class="mt-1 block text-sm opacity-90">{{ t('Anotá esta tzedaká en Parnasá y te calcula solo cuánto te queda por dar. Se prueba gratis.', 'Log this gift in Parnasá and it works out how much you have left to give. Free to try.') }}</span>
          <span class="mt-3 inline-block rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-sky-900">{{ t('Anotarla en Parnasá →', 'Log it in Parnasá →') }}</span>
        </a>
      </template>
      <template v-else-if="info && ['rejected', 'cancelled'].includes(info.status)">
        <h1 class="font-display text-3xl font-extrabold">{{ t('El pago no se completó', 'The payment wasn’t completed') }}</h1>
        <p class="mt-3 text-lg text-white/90">{{ t('No se realizó ningún cobro. Podés intentarlo de nuevo.', 'You weren’t charged. You can try again.') }}</p>
      </template>
      <template v-else>
        <GoldCoin :size="84" spin aria-hidden="true">$</GoldCoin>
        <h1 class="mt-6 font-display text-3xl font-extrabold">{{ t('Estamos confirmando tu pago…', 'We’re confirming your payment…') }}</h1>
        <p class="mt-3 text-white/90">{{ PROVIDER_NAMES[info?.provider] || t('El medio de pago', 'The payment provider') }} {{ t('puede tardar unos instantes.', 'may take a few moments.') }}<template v-if="info?.provider === 'mercadopago'"> {{ t('Si pagaste en efectivo, se acredita cuando abones.', 'If you chose to pay in cash, it will be confirmed once you pay.') }}</template></p>
      </template>
      <RouterLink :to="back" class="btn-gold mt-8">{{ t('Volver a la alcancía', 'Back to the box') }}</RouterLink>
      <p class="mt-8 text-sm text-white/70">
        {{ t('CharityBox, hecho por', 'CharityBox, made by') }} <a :href="promoUrl(PROMOS.malka, 'gracias')" target="_blank" rel="noopener" class="font-semibold text-white underline decoration-white/40 underline-offset-2">Malka Digital</a>{{ t(': webs, apps y sistemas a medida.', ': custom websites, apps and software.') }}
      </p>
    </div>
  </main>
</template>

<style scoped>
.parnasa { color: #fff; background: linear-gradient(135deg, #0b4f7f, #18b6c9); box-shadow: 0 18px 40px -20px rgb(0 0 0 / .6); transition: transform .2s; }
.parnasa:hover { transform: translateY(-2px); }
</style>
