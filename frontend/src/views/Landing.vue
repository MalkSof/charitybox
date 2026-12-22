<script setup>
import { onMounted, ref } from 'vue'
import { api } from '../lib/api'
import { fmtMoney } from '../lib/format'
import { BASE_DOMAIN } from '../lib/tenant'
import { auth, loadMe } from '../lib/auth'
import BrandMark from '../components/BrandMark.vue'
import AdBanner from '../components/AdBanner.vue'
import { PROMOS, promoUrl } from '../lib/promos'

const cfg = ref(null)
onMounted(async () => {
  loadMe()
  cfg.value = await api('/config').catch(() => null)
})

const steps = [
  ['Creá tu cuenta', `Registrá tu institución y al instante tenés tu alcancía en tunombre.${BASE_DOMAIN}.`],
  ['Conectá MercadoPago', 'Con un clic vinculás tu cuenta. El dinero va directo a tu MercadoPago, sin intermediarios.'],
  ['Compartí y recaudá', 'Mandá el link por WhatsApp, redes o un QR. Seguí cada aporte en tiempo real desde el panel o la app.'],
]
const features = [
  ['Alcancías ilimitadas', 'Una general y todas las campañas que quieras: kimjá, becas, comedor, obras. Con meta y barra de progreso.'],
  ['Subdominio automático', `Cada institución queda publicada en su propio subdominio de ${BASE_DOMAIN}, con su logo y sus colores.`],
  ['Panel y app', 'Donaciones, donantes y exportación a Excel. Instalala en el celular como una app.'],
  ['Equipo con permisos', 'Sumá administradores y personas que solo consultan. Cada acción queda registrada.'],
  ['Sin comisión de la plataforma', 'CharityBox no se queda con nada de las donaciones. Solo aplica la comisión de MercadoPago.'],
  ['Dominio propio (opcional)', '¿Querés donar.tuinstitucion.org? Lo activamos con un pago anual.'],
]
</script>

<template>
  <div>
    <header class="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
      <BrandMark />
      <nav class="flex items-center gap-2">
        <RouterLink v-if="auth.user" to="/panel" class="btn-primary !bg-teal-700">Ir al panel</RouterLink>
        <template v-else>
          <RouterLink to="/ingresar" class="btn-ghost">Ingresar</RouterLink>
          <RouterLink to="/registro" class="btn-primary !bg-teal-700">Crear alcancía</RouterLink>
        </template>
      </nav>
    </header>

    <section class="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-10 lg:grid-cols-2">
      <div>
        <p class="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">100% gratis para instituciones</p>
        <h1 class="mt-4 text-4xl font-extrabold leading-tight text-stone-900 sm:text-5xl">
          La alcancía digital de tu institución, <span class="text-teal-700">conectada a MercadoPago</span>.
        </h1>
        <p class="mt-5 text-lg text-stone-600">
          Shules, escuelas, comedores, fundaciones y comunidades reciben tzedaká y donaciones online en minutos.
          Cada una con su propia página: <strong>tuinstitucion.{{ BASE_DOMAIN }}</strong>.
        </p>
        <div class="mt-8 flex flex-wrap gap-3">
          <RouterLink to="/registro" class="btn-primary !bg-teal-700 px-6 py-3.5 text-base">Crear mi alcancía gratis</RouterLink>
          <RouterLink to="/i/demo" class="btn-ghost px-6 py-3.5 text-base">Ver una demo</RouterLink>
        </div>
      </div>
      <div class="relative">
        <div class="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-teal-100 to-amber-100" />
        <div class="card space-y-4 !p-6">
          <div class="flex items-center gap-3">
            <div class="grid h-12 w-12 place-items-center rounded-xl bg-teal-700 text-xl font-black text-white">K</div>
            <div>
              <p class="font-bold">Kehilá Demo</p>
              <p class="text-xs text-stone-500">demo.{{ BASE_DOMAIN }}</p>
            </div>
          </div>
          <div class="rounded-xl bg-stone-50 p-4">
            <p class="font-semibold">Kimjá de Pesaj</p>
            <div class="mt-2 h-2.5 overflow-hidden rounded-full bg-stone-200"><div class="h-full w-[68%] rounded-full bg-teal-600" /></div>
            <p class="mt-1.5 text-xs text-stone-500">68% de la meta · 214 aportes</p>
          </div>
          <div class="grid grid-cols-4 gap-2 text-center text-sm font-bold">
            <span class="rounded-lg bg-white py-2 ring-1 ring-stone-200">$1.000</span>
            <span class="rounded-lg bg-teal-700 py-2 text-white">$2.500</span>
            <span class="rounded-lg bg-white py-2 ring-1 ring-stone-200">$5.000</span>
            <span class="rounded-lg bg-white py-2 ring-1 ring-stone-200">$18.000</span>
          </div>
          <div class="rounded-xl bg-sky-500 py-3 text-center font-semibold text-white">Donar con MercadoPago</div>
        </div>
      </div>
    </section>

    <section class="bg-white py-16">
      <div class="mx-auto max-w-6xl px-5">
        <h2 class="text-center text-3xl font-extrabold">Así de simple</h2>
        <div class="mt-10 grid gap-6 md:grid-cols-3">
          <div v-for="(s, i) in steps" :key="i" class="rounded-2xl bg-stone-50 p-6">
            <span class="grid h-9 w-9 place-items-center rounded-full bg-teal-700 font-bold text-white">{{ i + 1 }}</span>
            <h3 class="mt-4 text-lg font-bold">{{ s[0] }}</h3>
            <p class="mt-1 text-stone-600">{{ s[1] }}</p>
          </div>
        </div>
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-5 py-16">
      <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="f in features" :key="f[0]" class="card">
          <h3 class="font-bold text-stone-900">{{ f[0] }}</h3>
          <p class="mt-1 text-sm text-stone-600">{{ f[1] }}</p>
        </div>
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-5 pb-16">
      <h2 class="text-center text-3xl font-extrabold">Precios</h2>
      <div class="mx-auto mt-8 grid max-w-3xl gap-5 md:grid-cols-2">
        <div class="card !p-7 ring-2 !ring-teal-700">
          <p class="font-semibold text-teal-700">Gratis</p>
          <p class="mt-2 text-4xl font-extrabold">$0</p>
          <p class="mt-1 text-sm text-stone-500">para siempre</p>
          <ul class="mt-5 space-y-2 text-sm text-stone-700">
            <li>✓ tuinstitucion.{{ BASE_DOMAIN }}</li>
            <li>✓ Alcancías y campañas ilimitadas</li>
            <li>✓ Panel, app y exportación</li>
            <li>✓ 0% de comisión de la plataforma</li>
            <li class="text-stone-500">· Incluye publicidad de Malka Digital</li>
          </ul>
          <RouterLink to="/registro" class="btn-primary mt-6 w-full !bg-teal-700">Empezar gratis</RouterLink>
        </div>
        <div class="card !p-7">
          <p class="font-semibold text-amber-700">Dominio propio</p>
          <p class="mt-2 text-4xl font-extrabold">{{ cfg ? fmtMoney(cfg.custom_domain.price) : '—' }}</p>
          <p class="mt-1 text-sm text-stone-500">por {{ cfg?.custom_domain.period_months || 12 }} meses</p>
          <ul class="mt-5 space-y-2 text-sm text-stone-700">
            <li>✓ Todo lo del plan gratis</li>
            <li>✓ Tu alcancía en donar.tuinstitucion.org</li>
            <li>✓ Certificado SSL incluido</li>
            <li>✓ Pago con MercadoPago desde el panel</li>
          </ul>
          <RouterLink to="/registro" class="btn-ghost mt-6 w-full">Lo activo desde el panel</RouterLink>
        </div>
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-5 pb-16">
      <AdBanner :ad="cfg?.ads" place="landing" :only="['malka', 'parnasa']" />
    </section>

    <footer class="border-t border-stone-200 bg-white py-8 text-center text-sm text-stone-500">
      CharityBox es un producto de <a :href="promoUrl(PROMOS.malka, 'landing-footer')" target="_blank" rel="noopener" class="font-semibold text-stone-700 hover:underline">Malka Digital</a>
      · Probá también <a :href="promoUrl(PROMOS.parnasa, 'landing-footer')" target="_blank" rel="noopener" class="font-semibold text-sky-700 hover:underline">Parnasá</a>, para llevar tu maaser
    </footer>
  </div>
</template>
