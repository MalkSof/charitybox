<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../lib/api'
import { fmtMoney } from '../lib/format'
import { lang, LOGIN, SIGNUP, t } from '../lib/i18n'
import { reducedMotion, vReveal } from '../lib/motion'
import { heroShades } from '../lib/color'
import { toSlug } from '../lib/slug'
import { publicUrlFor } from '../lib/tenant'
import { auth, loadMe } from '../lib/auth'
import AdBanner from '../components/AdBanner.vue'
import BrandMark from '../components/BrandMark.vue'
import CoinDrop from '../components/CoinDrop.vue'
import LangSwitch from '../components/LangSwitch.vue'
import GoldCoin from '../components/GoldCoin.vue'
import ProgressBar from '../components/ProgressBar.vue'
import { PROMOS, promoUrl } from '../lib/promos'
import { faq } from '../content/faq'
import { GUIDES } from '../content/pages'

const router = useRouter()
const cfg = ref(null)
onMounted(async () => {
  loadMe()
  cfg.value = await api('/config').catch(() => null)
})

// La portada es una alcancía de verdad: toma el nombre y el color de quien la está mirando.
const COLORS = [[t('Verde', 'Green'), '#0f766e'], [t('Azul', 'Blue'), '#1d4ed8'], [t('Bordó', 'Burgundy'), '#9f1239'], [t('Violeta', 'Purple'), '#6d28d9'], [t('Terracota', 'Terracotta'), '#b4431a']]
// Los ejemplos van en la moneda de quien lee.
const CURRENCY = t('ARS', 'USD')
const AMOUNTS = t([1000, 2500, 5000, 10000], [18, 36, 100, 180])
const money = (n) => fmtMoney(n, CURRENCY)
const name = ref('')
const color = ref(COLORS[0][1])
const amount = ref(AMOUNTS[1])
const coin = ref(null)
const dropped = ref(false)
let timer = null

const heroVars = computed(() => {
  const { from, to } = heroShades(color.value)
  return { '--hero-from': from, '--hero-to': to }
})
const address = computed(() => publicUrlFor(toSlug(name.value) || t('tuinstitucion', 'yourorganization')).replace('https://', ''))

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
  router.push({ path: SIGNUP, query: nombre ? { nombre } : {} })
}
function backToTop() {
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })
  document.getElementById('nombre')?.focus({ preventScroll: true })
}

const guides = GUIDES.filter((g) => g[lang]).map((g) => g[lang])

const causes = t([
  { title: 'Kimjá de Pesaj', text: 'Que a ninguna familia le falte.', raised: 1360000, goal: 2000000, donors: 214, color: '#0f766e' },
  { title: 'Becas escolares', text: 'Útiles y cuotas para todo el año.', raised: 675000, goal: 1500000, donors: 96, color: '#1d4ed8' },
  { title: 'Comedor', text: 'Un plato caliente todos los días.', raised: 890000, goal: 1000000, donors: 178, color: '#b4431a' },
], [
  { title: 'Passover food fund', text: 'So no family goes without.', raised: 13600, goal: 20000, donors: 214, color: '#0f766e' },
  { title: 'School scholarships', text: 'Tuition and supplies for the whole year.', raised: 6750, goal: 15000, donors: 96, color: '#1d4ed8' },
  { title: 'Food pantry', text: 'A hot meal every day.', raised: 8900, goal: 10000, donors: 178, color: '#b4431a' },
])
const months = [60, 85, 70, 110, 150, 130, 175, 160, 210, 240, 290, 340]
const monthTotal = t(340000, 3400)
const movements = t(
  [['Sara', 'Kimjá de Pesaj', 5000], ['Anónimo', 'Comedor', 10000], ['David', 'Becas escolares', 2500]],
  [['Sarah', 'Passover food fund', 54], ['Anonymous', 'Food pantry', 100], ['David', 'School scholarships', 36]],
)
const panel = [
  [t('Cada aporte, con nombre y dedicatoria', 'Every gift, with its name and dedication'), t('Filtrá por alcancía o por fecha y descargá todo para abrirlo en Excel.', 'Filter by box or date and download everything to open in Excel.')],
  [t('Un equipo con permisos', 'A team with permissions'), t('Sumá administradores y personas que solo consultan. Cada acción queda registrada.', 'Add administrators and view-only members. Every action is logged.')],
  [t('En la compu y en el celular', 'On your computer and your phone'), t('El panel se instala como una app, sin pasar por ninguna tienda.', 'The dashboard installs like an app, with no app store involved.')],
]
const steps = [
  [t('Creá tu cuenta', 'Create your account'), t('Poné el nombre de tu institución y tu alcancía queda publicada con su propia dirección.', 'Enter your organization’s name and your box goes live at its own address.')],
  t(
    ['Conectá tu cuenta', 'Vinculá MercadoPago, Stripe o los dos desde el panel. Ahí van a llegar las donaciones.'],
    ['Connect Stripe', 'Link your organization’s Stripe account from the dashboard. That’s where donations will arrive.'],
  ),
  [t('Compartí tu link', 'Share your link'), t('Mandalo por WhatsApp, ponelo en tus redes o en la cartelera de la entrada.', 'Send it by text or email, post it on social media or pin it to the notice board.')],
]
const questions = faq[lang]
</script>

<template>
  <div class="overflow-x-clip bg-stone-50">
    <!-- 1. La alcancía de quien la mira -->
    <div class="hero stage-bg" :style="heroVars">
      <header class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5">
        <BrandMark light />
        <nav class="flex items-center gap-0 text-sm font-semibold sm:gap-2">
          <LangSwitch class="whitespace-nowrap rounded-xl px-2 py-3 hover:bg-white/10 sm:px-3" />
          <RouterLink v-if="auth.user" to="/panel" class="nav-main">{{ t('Ir al panel', 'Dashboard') }}</RouterLink>
          <template v-else>
            <RouterLink :to="LOGIN" class="whitespace-nowrap rounded-xl px-2 py-3 hover:bg-white/10 sm:px-3">{{ t('Ingresar', 'Sign in') }}</RouterLink>
            <RouterLink :to="SIGNUP" class="nav-main">{{ t('Crear', 'Create') }}<span class="max-[479px]:hidden">{{ t(' alcancía', ' a box') }}</span></RouterLink>
          </template>
        </nav>
      </header>

      <main class="mx-auto grid max-w-6xl grid-cols-1 items-center gap-x-10 gap-y-12 px-5 pb-24 pt-8 lg:grid-cols-[1.1fr_1fr] lg:pb-28 lg:pt-6">
        <div class="text-center lg:text-left">
          <h1 class="headline text-[2.6rem] sm:text-6xl lg:text-[4.25rem]">{{ t('La alcancía de siempre, en el celular de todos', 'The charity box you know, now on every phone') }}</h1>
          <p class="mx-auto mt-5 max-w-lg text-lg text-white/90 sm:text-xl lg:mx-0">
            {{ t('Shules, escuelas, comedores y fundaciones reciben donaciones con MercadoPago o Stripe. Gratis y sin comisión de CharityBox.', 'Synagogues, schools, food pantries and nonprofits collect donations by card, paid straight to their own Stripe account. Free, with no CharityBox fees.') }}
          </p>

          <form class="mx-auto mt-8 max-w-lg text-left lg:mx-0" @submit.prevent="start">
            <label for="nombre" class="block font-semibold">{{ t('¿Cómo se llama tu institución?', 'What’s your organization called?') }}</label>
            <div class="mt-2 flex flex-col gap-3 sm:flex-row">
              <input
                id="nombre" v-model="name" maxlength="120" autocomplete="organization" :placeholder="t('Escribí el nombre', 'Type the name')"
                class="min-w-0 flex-1 rounded-2xl bg-white px-5 py-4 text-lg font-semibold text-stone-900 outline-none placeholder:font-normal placeholder:text-stone-500 focus:ring-4 focus:ring-amber-300"
              />
              <button class="btn-gold shrink-0">{{ t('Crearla gratis', 'Create it for free') }}</button>
            </div>
            <p class="mt-4 text-white/85 [overflow-wrap:anywhere]">{{ t('Va a estar en', 'It will live at') }} <strong class="text-white">{{ address }}</strong></p>
          </form>
        </div>

        <section class="text-center" :aria-label="t('Probá la alcancía', 'Try the box')">
          <p class="font-display text-3xl font-extrabold leading-tight [overflow-wrap:anywhere]">{{ name.trim() || t('Tu institución', 'Your organization') }}</p>
          <p class="mt-1 font-semibold text-white/90" aria-live="polite">{{ dropped ? t('¡Así se siente donar! Es una prueba, no se cobró nada.', 'That’s what giving feels like! This is a demo, nothing was charged.') : t('Probala: deslizá la moneda hasta la alcancía', 'Try it: slide the coin into the box') }}</p>
          <div class="mt-2 flex justify-center"><CoinDrop ref="coin" class="shrink-0" :amount="amount" :currency="CURRENCY" :disabled="dropped" @drop="drop" /></div>
          <div class="mt-5 flex flex-wrap justify-center gap-1.5 sm:gap-2" role="group" :aria-label="t('Elegí el monto', 'Choose the amount')">
            <button v-for="a in AMOUNTS" :key="a" type="button" class="chip" :aria-pressed="amount === a" :disabled="dropped" @click="amount = a">{{ money(a) }}</button>
          </div>
          <div class="mt-4 flex items-center justify-center gap-1" role="group" :aria-label="t('Elegí el color de tu institución', 'Choose your organization’s color')">
            <span class="mr-1 text-sm font-semibold text-white/90">{{ t('Tu color', 'Your color') }}</span>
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
          <h2 class="headline text-4xl sm:text-5xl"><span class="sr-only">0% </span>{{ t('de comisión de CharityBox', 'CharityBox fees') }}</h2>
          <p class="mx-auto mt-4 max-w-xl text-lg sm:text-xl lg:mx-0">{{ t('Lo que donan va directo a la cuenta de MercadoPago o Stripe de tu institución. Solo se descuenta la comisión del medio de pago.', 'What people give goes straight to your organization’s Stripe account. Only Stripe’s processing fee applies.') }}</p>
        </div>
      </div>
    </section>

    <!-- 3. Causas -->
    <section class="mx-auto max-w-6xl px-5 py-20 sm:py-28">
      <h2 v-reveal class="headline max-w-2xl text-4xl text-stone-900 sm:text-5xl">{{ t('Una alcancía para cada causa', 'A box for every cause') }}</h2>
      <p v-reveal="80" class="mt-4 max-w-xl text-lg text-stone-600">{{ t('Abrí todas las que necesites, ponele una meta a cada una y que todos vean cuánto falta.', 'Open as many as you need, give each one a goal and let everyone see how much is left.') }}</p>
      <div class="mt-10 grid gap-4 md:grid-cols-3">
        <article v-for="(c, i) in causes" :key="c.title" v-reveal="i * 100" class="cause" :style="{ '--color-brand': c.color }">
          <h3 class="font-display text-2xl font-bold text-stone-900">{{ c.title }}</h3>
          <p class="mb-8 mt-1 text-stone-600">{{ c.text }}</p>
          <ProgressBar class="mt-auto" :currency="CURRENCY" :raised="c.raised" :goal="c.goal" :donors="c.donors" />
        </article>
      </div>
      <p class="mt-4 text-sm text-stone-500">{{ t('Campañas y montos de ejemplo.', 'Sample campaigns and amounts.') }}</p>
    </section>

    <!-- 4. Panel -->
    <section class="bg-teal-100/70">
      <div class="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:py-28 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 v-reveal class="headline text-4xl text-teal-950 sm:text-5xl">{{ t('Sabés quién donó, cuánto y para qué', 'Know who gave, how much and what for') }}</h2>
          <dl class="mt-8 space-y-6">
            <div v-for="(p, i) in panel" :key="p[0]" v-reveal="i * 80">
              <dt class="font-display text-xl font-bold text-teal-950">{{ p[0] }}</dt>
              <dd class="mt-1 text-teal-950/80">{{ p[1] }}</dd>
            </div>
          </dl>
        </div>
        <div v-reveal="120" class="board" role="img" :aria-label="t('Ejemplo del panel: recaudación por mes y últimos aportes', 'Sample dashboard: donations by month and latest gifts')">
          <div class="flex items-end justify-between gap-4">
            <div>
              <p class="text-sm text-stone-500">{{ t('Este mes', 'This month') }}</p>
              <p class="font-display text-4xl font-extrabold text-stone-900">{{ money(monthTotal) }}</p>
            </div>
            <p class="text-right text-sm text-stone-500"><strong class="block text-lg text-stone-900">214</strong>{{ t('donantes', 'donors') }}</p>
          </div>
          <div class="mt-6 flex h-36 items-end gap-1.5">
            <span v-for="(m, i) in months" :key="i" class="bar" :style="{ height: `${(m / 340) * 100}%`, transitionDelay: `${250 + i * 45}ms` }" />
          </div>
          <ul class="mt-6 divide-y divide-stone-100">
            <li v-for="m in movements" :key="m[0]" class="flex items-center justify-between gap-3 py-3">
              <span class="min-w-0 truncate"><strong class="text-stone-900">{{ m[0] }}</strong> <span class="text-stone-500">{{ t('para', 'for') }} {{ m[1] }}</span></span>
              <strong class="shrink-0 text-stone-900">{{ money(m[2]) }}</strong>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <!-- 5. Pasos -->
    <section class="mx-auto max-w-6xl px-5 py-20 sm:py-28">
      <h2 v-reveal class="headline text-center text-4xl text-stone-900 sm:text-5xl">{{ t('Empezás en tres pasos', 'Start in three steps') }}</h2>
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
          <h2 class="headline text-4xl text-stone-900 sm:text-5xl">{{ t('Gratis, para siempre', 'Free, forever') }}</h2>
          <ul class="mt-6 space-y-2.5 text-lg text-stone-700">
            <li>{{ t('Tu dirección propia y tu alcancía publicada', 'Your box online at its own address') }}</li>
            <li>{{ t('Todas las campañas que quieras', 'As many campaigns as you like') }}</li>
            <li>{{ t('Tu logo, tu color y tu mensaje de gracias', 'Your logo, your color and your thank-you message') }}</li>
            <li>{{ t('Panel, equipo y descarga de donaciones', 'Dashboard, team access and donation downloads') }}</li>
          </ul>
          <p class="mt-5 text-stone-500">{{ t('Incluye publicidad de Malka Digital.', 'Includes ads from Malka Digital.') }}</p>
          <RouterLink :to="SIGNUP" class="btn-gold mt-8">{{ t('Crear mi alcancía', 'Create my box') }}</RouterLink>
        </div>
        <div class="flex flex-col bg-stone-100 p-7 sm:p-10">
          <h3 class="font-display text-2xl font-bold text-stone-900">{{ t('¿Querés tu propio dominio?', 'Want your own domain?') }}</h3>
          <p class="mt-2 text-stone-600">{{ t('Tu alcancía en', 'Your box at') }} <strong class="[overflow-wrap:anywhere]">{{ t('donar.tuinstitucion.org', 'give.yourorganization.org') }}</strong>{{ t(', con certificado de seguridad incluido.', ', security certificate included.') }}</p>
          <p v-if="cfg" class="mt-6 font-display text-3xl font-extrabold text-stone-900">{{ fmtMoney(cfg.custom_domain.price, cfg.custom_domain.currency) }}</p>
          <p v-if="cfg" class="text-stone-600">{{ t('por', 'for') }} {{ cfg.custom_domain.period_months }} {{ t('meses', 'months') }}</p>
          <p class="mt-6 text-stone-600 md:mt-auto md:pt-6">{{ t('Es opcional y lo activás cuando quieras desde el panel.', 'It’s optional, and you can turn it on from the dashboard at any time.') }}</p>
        </div>
      </div>
    </section>

    <!-- 7. Preguntas -->
    <section class="mx-auto max-w-3xl px-5 pb-20 sm:pb-28">
      <h2 v-reveal class="headline text-center text-4xl text-stone-900 sm:text-5xl">{{ t('Lo que todos preguntan', 'What everyone asks') }}</h2>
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
        <h2 class="headline mt-6 text-4xl [overflow-wrap:anywhere] sm:text-6xl">{{ name.trim() ? t(`La alcancía de ${name.trim()} te está esperando`, `${name.trim()}’s box is waiting for you`) : t('Tu alcancía puede estar lista hoy', 'Your box can be ready today') }}</h2>
        <div class="mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
          <button v-if="name.trim()" type="button" class="btn-gold" @click="start">{{ t('Crearla gratis', 'Create it for free') }}</button>
          <button v-else type="button" class="btn-gold" @click="backToTop">{{ t('Ponerle nombre', 'Give it a name') }}</button>
          <RouterLink to="/i/demo" class="rounded-lg px-3 py-3 font-semibold underline decoration-white/40 underline-offset-4 hover:decoration-white">{{ t('Ver una alcancía de ejemplo', 'See a sample box') }}</RouterLink>
        </div>
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-5 py-12">
      <AdBanner :ad="cfg?.ads" place="landing" :only="['malka', 'parnasa']" />
    </section>

    <footer class="border-t border-stone-200 bg-white px-5 py-8 text-center text-sm text-stone-500">
      <nav class="mb-6 flex flex-wrap justify-center gap-x-6 gap-y-3" :aria-label="t('Guías', 'Guides')">
        <RouterLink v-for="g in guides" :key="g.path" :to="g.path" class="font-semibold text-stone-700 hover:underline">{{ g.nav }}</RouterLink>
      </nav>
      {{ t('CharityBox es un producto de', 'CharityBox is made by') }} <a :href="promoUrl(PROMOS.malka, 'landing-footer')" target="_blank" rel="noopener" class="font-semibold text-stone-700 hover:underline">Malka Digital</a>
      · {{ t('Probá también', 'Also try') }} <a :href="promoUrl(PROMOS.parnasa, 'landing-footer')" target="_blank" rel="noopener" class="font-semibold text-sky-700 hover:underline">Parnasá</a>{{ t(', para llevar tu maaser', ', to keep track of your maaser') }}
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
