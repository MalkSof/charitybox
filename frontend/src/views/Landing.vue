<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../lib/api'
import { fmtMoney } from '../lib/format'
import { reducedMotion, vReveal } from '../lib/motion'
import { heroShades } from '../lib/publicOrg'
import { toSlug } from '../lib/slug'
import { publicUrlFor } from '../lib/tenant'
import { auth, loadMe } from '../lib/auth'
import AdBanner from '../components/AdBanner.vue'
import BrandMark from '../components/BrandMark.vue'
import CoinDrop from '../components/CoinDrop.vue'
import GoldCoin from '../components/GoldCoin.vue'
import ProgressBar from '../components/ProgressBar.vue'
import { PROMOS, promoUrl } from '../lib/promos'

const router = useRouter()
const cfg = ref(null)
onMounted(async () => {
  loadMe()
  cfg.value = await api('/config').catch(() => null)
})

// La portada es una alcancía de verdad: toma el nombre y el color de quien la está mirando.
const COLORS = [['Verde', '#0f766e'], ['Azul', '#1d4ed8'], ['Bordó', '#9f1239'], ['Violeta', '#6d28d9'], ['Terracota', '#b4431a']]
const AMOUNTS = [1000, 2500, 5000, 10000]
const name = ref('')
const color = ref(COLORS[0][1])
const amount = ref(2500)
const coin = ref(null)
const dropped = ref(false)
let timer = null

const heroVars = computed(() => {
  const { from, to } = heroShades(color.value)
  return { '--hero-from': from, '--hero-to': to }
})
const address = computed(() => publicUrlFor(toSlug(name.value) || 'tuinstitucion').replace('https://', ''))

async function drop() {
  if (dropped.value) return
  dropped.value = true
  await coin.value?.play()
  timer = setTimeout(() => {
    dropped.value = false
    coin.value?.reset()
  }, 2200)
}
onUnmounted(() => clearTimeout(timer))

function start() {
  const nombre = name.value.trim()
  router.push({ path: '/registro', query: nombre ? { nombre } : {} })
}
function backToTop() {
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })
  document.getElementById('nombre')?.focus({ preventScroll: true })
}

const causes = [
  { title: 'Kimjá de Pesaj', text: 'Que a ninguna familia le falte.', raised: 1360000, goal: 2000000, donors: 214, color: '#0f766e' },
  { title: 'Becas escolares', text: 'Útiles y cuotas para todo el año.', raised: 675000, goal: 1500000, donors: 96, color: '#1d4ed8' },
  { title: 'Comedor', text: 'Un plato caliente todos los días.', raised: 890000, goal: 1000000, donors: 178, color: '#b4431a' },
]
const months = [60, 85, 70, 110, 150, 130, 175, 160, 210, 240, 290, 340]
const movements = [['Sara', 'Kimjá de Pesaj', 5000], ['Anónimo', 'Comedor', 10000], ['David', 'Becas escolares', 2500]]
const panel = [
  ['Cada aporte, con nombre y dedicatoria', 'Filtrá por alcancía o por fecha y descargá todo para abrirlo en Excel.'],
  ['Un equipo con permisos', 'Sumá administradores y personas que solo consultan. Cada acción queda registrada.'],
  ['En la compu y en el celular', 'El panel se instala como una app, sin pasar por ninguna tienda.'],
]
const steps = [
  ['Creá tu cuenta', 'Poné el nombre de tu institución y tu alcancía queda publicada con su propia dirección.'],
  ['Conectá MercadoPago', 'Vinculá la cuenta de la institución desde el panel. Ahí van a llegar las donaciones.'],
  ['Compartí tu link', 'Mandalo por WhatsApp, ponelo en tus redes o en la cartelera de la entrada.'],
]
const questions = [
  ['¿CharityBox se queda con algo de lo que donan?', 'No. La plataforma no cobra comisión. La única que se descuenta es la de MercadoPago por procesar el pago.'],
  ['¿A dónde llega la plata?', 'Directo a la cuenta de MercadoPago de tu institución. CharityBox nunca la recibe ni la retiene.'],
  ['¿El donante tiene que registrarse?', 'No en CharityBox. Elige el monto, desliza la moneda y paga en MercadoPago. Puede dejar su nombre y una dedicatoria, o donar de forma anónima.'],
  ['¿Cómo puede ser gratis?', 'Las alcancías muestran publicidad de productos de Malka Digital, que es quien hace CharityBox. Con eso se sostiene.'],
  ['¿Puedo usar mi propio dominio?', 'Sí, es lo único pago. Tu alcancía pasa a estar en una dirección como donar.tuinstitucion.org.'],
]
</script>

<template>
  <div class="overflow-x-clip bg-stone-50">
    <!-- 1. La alcancía de quien la mira -->
    <div class="hero stage-bg" :style="heroVars">
      <header class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5">
        <BrandMark light />
        <nav class="flex items-center gap-1 text-sm font-semibold sm:gap-2">
          <RouterLink v-if="auth.user" to="/panel" class="nav-main">Ir al panel</RouterLink>
          <template v-else>
            <RouterLink to="/ingresar" class="rounded-xl px-3 py-3 hover:bg-white/10">Ingresar</RouterLink>
            <RouterLink to="/registro" class="nav-main">Crear<span class="max-[359px]:hidden"> alcancía</span></RouterLink>
          </template>
        </nav>
      </header>

      <main class="mx-auto grid max-w-6xl grid-cols-1 items-center gap-x-10 gap-y-12 px-5 pb-24 pt-8 lg:grid-cols-[1.1fr_1fr] lg:pb-28 lg:pt-6">
        <div class="text-center lg:text-left">
          <h1 class="headline text-[2.6rem] sm:text-6xl lg:text-[4.25rem]">La alcancía de siempre, en el celular de todos</h1>
          <p class="mx-auto mt-5 max-w-lg text-lg text-white/90 sm:text-xl lg:mx-0">
            Shules, escuelas, comedores y fundaciones reciben donaciones con MercadoPago. Gratis y sin comisión de CharityBox.
          </p>

          <form class="mx-auto mt-8 max-w-lg text-left lg:mx-0" @submit.prevent="start">
            <label for="nombre" class="block font-semibold">¿Cómo se llama tu institución?</label>
            <div class="mt-2 flex flex-col gap-3 sm:flex-row">
              <input
                id="nombre" v-model="name" maxlength="120" autocomplete="organization" placeholder="Escribí el nombre"
                class="min-w-0 flex-1 rounded-2xl bg-white px-5 py-4 text-lg font-semibold text-stone-900 outline-none placeholder:font-normal placeholder:text-stone-500 focus:ring-4 focus:ring-amber-300"
              />
              <button class="btn-gold shrink-0">Crearla gratis</button>
            </div>
            <p class="mt-4 text-white/85 [overflow-wrap:anywhere]">Va a estar en <strong class="text-white">{{ address }}</strong></p>
          </form>
        </div>

        <section class="text-center" aria-label="Probá la alcancía">
          <p class="font-display text-3xl font-extrabold leading-tight [overflow-wrap:anywhere]">{{ name.trim() || 'Tu institución' }}</p>
          <p class="mt-1 font-semibold text-white/90" aria-live="polite">{{ dropped ? '¡Así se siente donar! Es una prueba, no se cobró nada.' : 'Probala: deslizá la moneda hasta la alcancía' }}</p>
          <div class="mt-2 flex justify-center"><CoinDrop ref="coin" class="shrink-0" :amount="amount" :disabled="dropped" @drop="drop" /></div>
          <div class="mt-5 flex flex-wrap justify-center gap-1.5 sm:gap-2" role="group" aria-label="Elegí el monto">
            <button v-for="a in AMOUNTS" :key="a" type="button" class="chip" :aria-pressed="amount === a" :disabled="dropped" @click="amount = a">{{ fmtMoney(a) }}</button>
          </div>
          <div class="mt-4 flex items-center justify-center gap-1" role="group" aria-label="Elegí el color de tu institución">
            <span class="mr-1 text-sm font-semibold text-white/90">Tu color</span>
            <button v-for="[label, hex] in COLORS" :key="hex" type="button" class="swatch" :aria-label="label" :aria-pressed="color === hex" @click="color = hex"><i :style="{ background: hex }" /></button>
          </div>
        </section>
      </main>
    </div>

    <!-- 2. Sin comisión -->
    <section class="relative -mt-8 rounded-t-[2rem] bg-amber-400 text-amber-950">
      <div class="mx-auto grid max-w-6xl items-center gap-8 px-5 py-16 sm:py-20 lg:grid-cols-[auto_1fr] lg:gap-16">
        <p v-reveal class="zero" aria-hidden="true"><GoldCoin :size="210" shine><span class="text-[8.5rem] leading-none">0</span></GoldCoin><span>%</span></p>
        <div v-reveal="100" class="text-center lg:text-left">
          <h2 class="headline text-4xl sm:text-5xl"><span class="sr-only">0% </span>de comisión de CharityBox</h2>
          <p class="mx-auto mt-4 max-w-xl text-lg sm:text-xl lg:mx-0">Lo que donan va directo a la cuenta de MercadoPago de tu institución. Solo se descuenta la comisión de MercadoPago.</p>
        </div>
      </div>
    </section>

    <!-- 3. Causas -->
    <section class="mx-auto max-w-6xl px-5 py-20 sm:py-28">
      <h2 v-reveal class="headline max-w-2xl text-4xl text-stone-900 sm:text-5xl">Una alcancía para cada causa</h2>
      <p v-reveal="80" class="mt-4 max-w-xl text-lg text-stone-600">Abrí todas las que necesites, ponele una meta a cada una y que todos vean cuánto falta.</p>
      <div class="mt-10 grid gap-4 md:grid-cols-3">
        <article v-for="(c, i) in causes" :key="c.title" v-reveal="i * 100" class="cause" :style="{ '--color-brand': c.color }">
          <h3 class="font-display text-2xl font-bold text-stone-900">{{ c.title }}</h3>
          <p class="mb-8 mt-1 text-stone-600">{{ c.text }}</p>
          <ProgressBar class="mt-auto" :raised="c.raised" :goal="c.goal" :donors="c.donors" />
        </article>
      </div>
      <p class="mt-4 text-sm text-stone-500">Campañas y montos de ejemplo.</p>
    </section>

    <!-- 4. Panel -->
    <section class="bg-teal-100/70">
      <div class="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:py-28 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 v-reveal class="headline text-4xl text-teal-950 sm:text-5xl">Sabés quién donó, cuánto y para qué</h2>
          <dl class="mt-8 space-y-6">
            <div v-for="(p, i) in panel" :key="p[0]" v-reveal="i * 80">
              <dt class="font-display text-xl font-bold text-teal-950">{{ p[0] }}</dt>
              <dd class="mt-1 text-teal-950/80">{{ p[1] }}</dd>
            </div>
          </dl>
        </div>
        <div v-reveal="120" class="board" role="img" aria-label="Ejemplo del panel: recaudación por mes y últimos aportes">
          <div class="flex items-end justify-between gap-4">
            <div>
              <p class="text-sm text-stone-500">Este mes</p>
              <p class="font-display text-4xl font-extrabold text-stone-900">{{ fmtMoney(340000) }}</p>
            </div>
            <p class="text-right text-sm text-stone-500"><strong class="block text-lg text-stone-900">214</strong>donantes</p>
          </div>
          <div class="mt-6 flex h-36 items-end gap-1.5">
            <span v-for="(m, i) in months" :key="i" class="bar" :style="{ height: `${(m / 340) * 100}%`, transitionDelay: `${250 + i * 45}ms` }" />
          </div>
          <ul class="mt-6 divide-y divide-stone-100">
            <li v-for="m in movements" :key="m[0]" class="flex items-center justify-between gap-3 py-3">
              <span class="min-w-0 truncate"><strong class="text-stone-900">{{ m[0] }}</strong> <span class="text-stone-500">para {{ m[1] }}</span></span>
              <strong class="shrink-0 text-stone-900">{{ fmtMoney(m[2]) }}</strong>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <!-- 5. Pasos -->
    <section class="mx-auto max-w-6xl px-5 py-20 sm:py-28">
      <h2 v-reveal class="headline text-center text-4xl text-stone-900 sm:text-5xl">Empezás en tres pasos</h2>
      <ol class="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
        <li v-for="(s, i) in steps" :key="s[0]" v-reveal="i * 120" class="flex gap-5 md:flex-col md:items-center md:text-center">
          <GoldCoin :size="76" aria-hidden="true">{{ i + 1 }}</GoldCoin>
          <div>
            <h3 class="font-display text-2xl font-bold text-stone-900">{{ s[0] }}</h3>
            <p class="mt-1 max-w-xs text-stone-600">{{ s[1] }}</p>
          </div>
        </li>
      </ol>
    </section>

    <!-- 6. Precios -->
    <section class="mx-auto max-w-5xl px-5 pb-20 sm:pb-28">
      <div v-reveal class="grid overflow-hidden rounded-[2rem] bg-white shadow-xl shadow-stone-900/5 ring-1 ring-stone-200 md:grid-cols-[1.35fr_1fr]">
        <div class="p-7 sm:p-10">
          <h2 class="headline text-4xl text-stone-900 sm:text-5xl">Gratis, para siempre</h2>
          <ul class="mt-6 space-y-2.5 text-lg text-stone-700">
            <li>Tu dirección propia y tu alcancía publicada</li>
            <li>Todas las campañas que quieras</li>
            <li>Tu logo, tu color y tu mensaje de gracias</li>
            <li>Panel, equipo y descarga de donaciones</li>
          </ul>
          <p class="mt-5 text-stone-500">Incluye publicidad de Malka Digital.</p>
          <RouterLink to="/registro" class="btn-gold mt-8">Crear mi alcancía</RouterLink>
        </div>
        <div class="flex flex-col bg-stone-100 p-7 sm:p-10">
          <h3 class="font-display text-2xl font-bold text-stone-900">¿Querés tu propio dominio?</h3>
          <p class="mt-2 text-stone-600">Tu alcancía en <strong class="[overflow-wrap:anywhere]">donar.tuinstitucion.org</strong>, con certificado de seguridad incluido.</p>
          <p v-if="cfg" class="mt-6 font-display text-3xl font-extrabold text-stone-900">{{ fmtMoney(cfg.custom_domain.price) }}</p>
          <p v-if="cfg" class="text-stone-600">por {{ cfg.custom_domain.period_months }} meses</p>
          <p class="mt-6 text-stone-600 md:mt-auto md:pt-6">Es opcional y lo activás cuando quieras desde el panel.</p>
        </div>
      </div>
    </section>

    <!-- 7. Preguntas -->
    <section class="mx-auto max-w-3xl px-5 pb-20 sm:pb-28">
      <h2 v-reveal class="headline text-center text-4xl text-stone-900 sm:text-5xl">Lo que todos preguntan</h2>
      <div class="mt-8 divide-y divide-stone-200 border-y border-stone-200">
        <details v-for="q in questions" :key="q[0]" class="group">
          <summary class="flex cursor-pointer items-center justify-between gap-4 rounded-lg py-5 text-lg font-bold text-stone-900">
            {{ q[0] }}
            <svg viewBox="0 0 24 24" class="h-5 w-5 shrink-0 text-teal-700 transition group-open:rotate-180" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
          </summary>
          <p class="pb-5 text-lg text-stone-600">{{ q[1] }}</p>
        </details>
      </div>
    </section>

    <!-- 8. Cierre -->
    <section class="hero stage-bg text-center" :style="heroVars">
      <div class="mx-auto max-w-3xl px-5 py-20 sm:py-28">
        <GoldCoin :size="88" shine aria-hidden="true">♥</GoldCoin>
        <h2 class="headline mt-6 text-4xl [overflow-wrap:anywhere] sm:text-6xl">{{ name.trim() ? `La alcancía de ${name.trim()} te está esperando` : 'Tu alcancía puede estar lista hoy' }}</h2>
        <div class="mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
          <button v-if="name.trim()" type="button" class="btn-gold" @click="start">Crearla gratis</button>
          <button v-else type="button" class="btn-gold" @click="backToTop">Ponerle nombre</button>
          <RouterLink to="/i/demo" class="rounded-lg px-3 py-3 font-semibold underline decoration-white/40 underline-offset-4 hover:decoration-white">Ver una alcancía de ejemplo</RouterLink>
        </div>
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-5 py-12">
      <AdBanner :ad="cfg?.ads" place="landing" :only="['malka', 'parnasa']" />
    </section>

    <footer class="border-t border-stone-200 bg-white px-5 py-8 text-center text-sm text-stone-500">
      CharityBox es un producto de <a :href="promoUrl(PROMOS.malka, 'landing-footer')" target="_blank" rel="noopener" class="font-semibold text-stone-700 hover:underline">Malka Digital</a>
      · Probá también <a :href="promoUrl(PROMOS.parnasa, 'landing-footer')" target="_blank" rel="noopener" class="font-semibold text-sky-700 hover:underline">Parnasá</a>, para llevar tu maaser
    </footer>
  </div>
</template>

<style scoped>
.stage-bg { transition: --hero-from .5s ease, --hero-to .5s ease; }
.headline { font-family: var(--font-display); font-weight: 800; line-height: 1.03; letter-spacing: -.025em; text-wrap: balance; }
.nav-main { border-radius: .85rem; padding: .75rem 1rem; background: #fff; color: #1c1917; transition: background .15s; }
.nav-main:hover { background: #fef3c7; }
.chip {
  border-radius: 1rem; padding: .7rem .9rem; font-family: var(--font-display); font-weight: 700; white-space: nowrap;
  background: rgb(255 255 255 / .13); box-shadow: inset 0 0 0 1px rgb(255 255 255 / .16); transition: background .2s, color .2s;
}
.chip:hover { background: rgb(255 255 255 / .24); }
.chip[aria-pressed="true"] { background: #fff; color: #1c1917; }
.swatch { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: 9999px; }
.swatch i { width: 1.75rem; height: 1.75rem; border-radius: 9999px; box-shadow: 0 0 0 2px rgb(255 255 255 / .55); transition: transform .2s, box-shadow .2s; }
.swatch:hover i { transform: scale(1.12); }
.swatch[aria-pressed="true"] i { box-shadow: 0 0 0 4px #fff; }
.hero :is(button, a):focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
.zero { display: flex; align-items: center; justify-content: center; gap: 1rem; font-family: var(--font-display); font-size: 11.5rem; font-weight: 800; line-height: 1; letter-spacing: -.04em; }
@media (max-width: 479px) {
  .zero { zoom: .72; }
  .chip { padding: .7rem .55rem; font-size: .875rem; }
}
@media (max-width: 359px) {
  .zero { zoom: .6; }
  .chip { padding-inline: .4rem; font-size: .8125rem; }
}
.cause {
  display: flex; flex-direction: column; padding: 1.75rem; border-radius: 1.75rem; background: #fff;
  box-shadow: 0 0 0 1px rgb(231 229 228 / .8), 0 14px 30px -20px rgb(28 25 23 / .3);
}
.board { padding: clamp(1.25rem, 4vw, 2rem); border-radius: 2rem; background: #fff; box-shadow: 0 40px 70px -40px rgb(4 47 46 / .5); }
.bar { flex: 1; border-radius: .4rem .4rem 0 0; background: #0d9488; transform-origin: bottom; }
.bar:last-child { background: #fbbf24; }
.reveal .bar { transform: scaleY(0); }
.reveal-in .bar { transform: none; transition: transform .7s cubic-bezier(.2, .9, .3, 1); }
summary { list-style: none; }
summary::-webkit-details-marker { display: none; }
summary:focus-visible { outline: 3px solid #0f766e; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .stage-bg { transition: none; } }
</style>
