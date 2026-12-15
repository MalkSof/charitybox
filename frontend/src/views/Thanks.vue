<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../lib/api'
import { fmtMoney } from '../lib/format'

const route = useRoute()
const info = ref(null)
let timer = null
let tries = 0

async function check() {
  const uuid = route.query.donacion
  if (!uuid || !/^[0-9a-f-]{36}$/i.test(uuid)) return
  try {
    info.value = await api(`/public/donations/${uuid}`)
  } catch { /* ignore */ }
  // La confirmación de MercadoPago puede tardar unos segundos.
  if (info.value?.status !== 'approved' && ++tries < 10) timer = setTimeout(check, 3000)
}

onMounted(check)
onUnmounted(() => clearTimeout(timer))
const back = route.params.slug ? `/i/${route.params.slug}` : '/'
</script>

<template>
  <div class="grid min-h-screen place-items-center p-6">
    <div class="card max-w-md text-center">
      <template v-if="info?.status === 'approved'">
        <div class="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-3xl">💛</div>
        <h1 class="mt-4 text-2xl font-extrabold">¡Gracias por tu aporte!</h1>
        <p class="mt-2 text-stone-600">Recibimos {{ fmtMoney(info.amount) }} para {{ info.organization }}.</p>
        <p v-if="info.thank_you_message" class="mt-3 italic text-stone-700">“{{ info.thank_you_message }}”</p>
      </template>
      <template v-else-if="info && ['rejected', 'cancelled'].includes(info.status)">
        <h1 class="text-2xl font-extrabold">El pago no se completó</h1>
        <p class="mt-2 text-stone-600">No se realizó ningún cobro. Podés intentarlo de nuevo.</p>
      </template>
      <template v-else>
        <div class="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-stone-200 border-t-teal-600" />
        <h1 class="mt-4 text-xl font-bold">Estamos confirmando tu pago…</h1>
        <p class="mt-2 text-sm text-stone-600">MercadoPago puede tardar unos instantes. Si pagaste en efectivo, se acredita cuando abones.</p>
      </template>
      <RouterLink :to="back" class="btn-primary mt-6">Volver a la alcancía</RouterLink>
    </div>
  </div>
</template>
