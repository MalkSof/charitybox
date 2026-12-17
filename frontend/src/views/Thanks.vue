<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, assetUrl } from '../lib/api'
import { fmtMoney } from '../lib/format'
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
  // La confirmación de MercadoPago puede tardar unos segundos.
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
        <CoinDrop celebrate :amount="info.amount" :logo="assetUrl(info.logo_url)" />
        <h1 class="mt-6 font-display text-4xl font-extrabold sm:text-5xl">¡Gracias por tu aporte!</h1>
        <p class="mt-3 text-lg text-white/90">Recibimos {{ fmtMoney(info.amount) }} para {{ info.organization }}.</p>
        <p v-if="info.thank_you_message" class="mx-auto mt-4 max-w-md font-display text-xl font-medium [overflow-wrap:anywhere]">“{{ info.thank_you_message }}”</p>
      </template>
      <template v-else-if="info && ['rejected', 'cancelled'].includes(info.status)">
        <h1 class="font-display text-3xl font-extrabold">El pago no se completó</h1>
        <p class="mt-3 text-lg text-white/90">No se realizó ningún cobro. Podés intentarlo de nuevo.</p>
      </template>
      <template v-else>
        <GoldCoin :size="84" spin aria-hidden="true">$</GoldCoin>
        <h1 class="mt-6 font-display text-3xl font-extrabold">Estamos confirmando tu pago…</h1>
        <p class="mt-3 text-white/90">MercadoPago puede tardar unos instantes. Si pagaste en efectivo, se acredita cuando abones.</p>
      </template>
      <RouterLink :to="back" class="btn-gold mt-8">Volver a la alcancía</RouterLink>
    </div>
  </main>
</template>
