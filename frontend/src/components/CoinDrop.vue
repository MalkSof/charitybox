<script setup>
// El acto de donar: una moneda que se desliza hasta la ranura de la alcancía.
// Emite "drop" al soltarla sobre la alcancía (o al tocarla / Enter). Quien lo usa decide si
// corresponde y llama a play() (cae adentro) o a reset() (vuelve a su lugar).
// Va siempre sobre un fondo .hero: los rayos de luz se dibujan por detrás del resto del contenido.
import { computed, onMounted, ref, watch } from 'vue'
import { currencySymbol, fmtMoney, fmtNumber } from '../lib/format'
import { t } from '../lib/i18n'
import { reducedMotion } from '../lib/motion'
import GoldCoin from './GoldCoin.vue'

const props = defineProps({
  amount: { type: Number, default: 0 },
  currency: { type: String, default: 'ARS' },
  disabled: Boolean,
  /** Logo de la institución: va impreso en el frente de la alcancía */
  logo: { type: String, default: null },
  /** Pantalla de gracias: la moneda cae sola y el festejo es más grande */
  celebrate: Boolean,
})
const emit = defineEmits(['drop'])

// Medidas en px dentro del escenario (ver estilos): la moneda mide 84 y arranca en top 8;
// la ranura está en y = 165.
const COIN = 84
const ABOVE_SLOT = 72
const INSIDE = 168

const coin = ref(null)
const pop = ref(null)
const flip = ref(null)
const boxBack = ref(null)
const boxFront = ref(null)
const x = ref(0)
const y = ref(0)
const state = ref('idle') // idle | drag | falling | inside
const burst = ref(false)
const logoFailed = ref(false)
let start = null
let last = null
let speed = 0
let moved = false

const symbol = computed(() => currencySymbol(props.currency))
const label = computed(() => (props.amount > 0 ? fmtMoney(props.amount, props.currency) : symbol.value))
// En la moneda el signo va chico arriba y el número grande, como en una moneda de verdad.
const engraved = computed(() => (props.amount > 0 ? fmtNumber(props.amount, props.currency === 'ARS' ? 0 : 2) : ''))
const engravedSize = computed(() => Math.min(24, 104 / engraved.value.length))
const locked = computed(() => props.disabled || props.celebrate || ['falling', 'inside'].includes(state.value))
// 0 = moneda en su lugar, 1 = sobre la ranura. La luz de la alcancía crece a medida que se acerca.
const closeness = computed(() => {
  if (state.value === 'idle') return 0
  if (state.value !== 'drag') return 1
  return Math.max(0, Math.min(1, y.value / ABOVE_SLOT)) * (Math.abs(x.value) < 100 ? 1 : 0.3)
})

// Chispas doradas que salen de la ranura, en abanico hacia arriba.
const sparks = computed(() => {
  const n = props.celebrate ? 40 : 24
  return Array.from({ length: n }, (_, i) => {
    const angle = ((-168 + (156 * i) / (n - 1)) * Math.PI) / 180
    const reach = (props.celebrate ? 175 : 135) * (0.5 + ((i * 37) % 50) / 100)
    return {
      '--dx': `${Math.round(Math.cos(angle) * reach)}px`,
      '--dy': `${Math.round(Math.sin(angle) * reach)}px`,
      '--delay': `${(i * 53) % 160}ms`,
      '--size': `${6 + ((i * 7) % 9)}px`,
    }
  })
})

const at = (dx, dy, r = 0) => `translate(${dx}px, ${dy}px) rotate(${r}deg)`

// La donación nunca debe quedar trabada por una animación (ej. pestaña en segundo plano).
function animate(el, frames, options) {
  const done = el.animate(frames, options).finished.catch(() => {})
  return Promise.race([done, new Promise((r) => setTimeout(r, (options.delay || 0) + options.duration + 300))])
}

/** La moneda aparece desde arriba, con un rebote. */
function enter(delay = 0) {
  if (reducedMotion()) return Promise.resolve()
  return animate(pop.value, [
    { opacity: 0, transform: 'translateY(-70px) scale(.7)' },
    { opacity: 1, transform: 'translateY(9px) scale(1)', offset: 0.6 },
    { opacity: 1, transform: 'translateY(-4px)', offset: 0.82 },
    { opacity: 1, transform: 'none' },
  ], { duration: 620, delay, easing: 'ease-out', fill: 'backwards' })
}

function down(e) {
  moved = false
  if (locked.value || (e.pointerType === 'mouse' && e.button !== 0)) return
  start = { x: e.clientX, y: e.clientY }
  last = { y: e.clientY, t: e.timeStamp }
  speed = 0
  coin.value.setPointerCapture(e.pointerId)
  state.value = 'drag'
}

function move(e) {
  if (!start) return
  x.value = Math.max(-140, Math.min(140, e.clientX - start.x))
  y.value = Math.max(-12, Math.min(112, e.clientY - start.y))
  const dt = e.timeStamp - last.t
  if (dt > 0) speed = 0.6 * ((e.clientY - last.y) / dt) + 0.4 * speed
  last = { y: e.clientY, t: e.timeStamp }
  if (Math.hypot(x.value, y.value) > 6) moved = true
}

function up(e) {
  if (!start) return
  start = null
  setTimeout(() => (moved = false)) // después del click que dispara el arrastre
  // Un envión decidido hacia abajo también vale, aunque no llegue hasta la ranura.
  const flicked = speed > 0.6 && y.value > 28 && Math.abs(x.value) < y.value && e.timeStamp - last.t < 80
  if (Math.abs(x.value) < 100 && (y.value > 42 || flicked)) emit('drop')
  else reset()
}

function cancel() {
  start = null
  if (state.value === 'drag') reset()
}

// Toque simple o teclado. Después de arrastrar, el navegador también dispara click: se ignora.
function click() {
  if (!moved && !locked.value) emit('drop')
}

async function play() {
  if (['falling', 'inside'].includes(state.value)) return
  if (!reducedMotion()) {
    const from = at(x.value, y.value, x.value * 0.14)
    state.value = 'drag'
    await animate(coin.value, [{ transform: from }, { transform: at(0, ABOVE_SLOT - 8) }], { duration: 260, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'forwards' })
    state.value = 'falling' // pasa por detrás del frente de la alcancía
    await animate(coin.value, [
      { transform: at(0, ABOVE_SLOT - 8), easing: 'ease-out' },
      { transform: at(0, ABOVE_SLOT - 20), offset: 0.32, easing: 'cubic-bezier(.55, 0, .9, .5)' },
      { transform: at(0, INSIDE) },
    ], { duration: 460, fill: 'forwards' })
  }
  state.value = 'inside'
  x.value = 0
  y.value = INSIDE
  coin.value.getAnimations().forEach((a) => a.cancel())
  navigator.vibrate?.([18, 40, 12])
  burst.value = true
  if (reducedMotion()) return
  const squash = [
    { transform: 'none' },
    { transform: 'scale(1.05, .92)', offset: 0.18 },
    { transform: 'scale(.97, 1.04) rotate(-1.4deg)', offset: 0.42 },
    { transform: 'scale(1.015, .985) rotate(1deg)', offset: 0.68 },
    { transform: 'none' },
  ]
  await Promise.all([boxBack, boxFront].map((b) => animate(b.value, squash, { duration: 620, easing: 'ease-out' })))
}

function reset() {
  const inside = state.value === 'inside'
  const from = at(x.value, y.value, x.value * 0.14)
  burst.value = false
  state.value = 'idle'
  x.value = 0
  y.value = 0
  if (inside) enter()
  else if (!reducedMotion()) animate(coin.value, [{ transform: from }, { transform: at(0, 0) }], { duration: 380, easing: 'cubic-bezier(.3, 1.5, .5, 1)' })
}

// Al cambiar el monto, la moneda gira y muestra el nuevo valor.
watch(() => props.amount, () => {
  if (state.value === 'idle' && !reducedMotion()) animate(flip.value, [{ transform: 'rotateY(0)' }, { transform: 'rotateY(360deg)' }], { duration: 520, easing: 'cubic-bezier(.2, .7, .3, 1)' })
})

onMounted(async () => {
  if (!reducedMotion()) {
    const rise = [{ opacity: 0, transform: 'translateY(50px) scale(.94)' }, { opacity: 1, transform: 'none' }]
    for (const b of [boxBack, boxFront]) animate(b.value, rise, { duration: 700, easing: 'cubic-bezier(.2, 1, .3, 1.1)', fill: 'backwards' })
  }
  await enter(320)
  if (props.celebrate) play()
})
defineExpose({ play, reset })
</script>

<template>
  <div class="stage" :class="[state, { burst, locked }]" :style="{ '--p': closeness }">
    <div class="rays" aria-hidden="true" />
    <div class="ground" aria-hidden="true" />

    <!-- La alcancía se dibuja dos veces: la moneda cae entre la capa de atrás y la de adelante. -->
    <div v-for="layer in ['back', 'front']" :key="layer" :ref="(el) => (layer === 'back' ? (boxBack = el) : (boxFront = el))" class="box" :class="layer" aria-hidden="true">
      <svg viewBox="0 0 220 196" width="220" height="196">
        <defs>
          <linearGradient :id="`body-${layer}`" x1="0" x2="1"><stop offset="0" stop-color="#dcdad6" /><stop offset=".14" stop-color="#fff" /><stop offset=".84" stop-color="#fff" /><stop offset="1" stop-color="#d6d3ce" /></linearGradient>
          <linearGradient :id="`lip-${layer}`" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" /><stop offset="1" stop-color="#e4e1dc" /></linearGradient>
          <linearGradient :id="`top-${layer}`" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#d9d5cf" /><stop offset="1" stop-color="#f4f2ef" /></linearGradient>
          <linearGradient :id="`rim-${layer}`" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#b45309" /><stop offset=".5" stop-color="#fcd34d" /><stop offset="1" stop-color="#d97706" /></linearGradient>
          <linearGradient :id="`shade-${layer}`" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#292524" stop-opacity=".26" /><stop offset="1" stop-color="#292524" stop-opacity="0" /></linearGradient>
        </defs>
        <path d="M16 40h188v136a20 20 0 0 1-20 20H36a20 20 0 0 1-20-20z" :fill="`url(#body-${layer})`" />
        <path d="M16 46h188v16H16z" :fill="`url(#shade-${layer})`" />
        <path d="M33 0h154q9 0 13 8l12 22H8L20 8q4-8 13-8z" :fill="`url(#top-${layer})`" />
        <rect x="4" y="28" width="212" height="22" rx="8" :fill="`url(#lip-${layer})`" />
        <rect x="53" y="7" width="114" height="16" rx="8" :fill="`url(#rim-${layer})`" />
        <rect x="57" y="10" width="106" height="10" rx="5" fill="#1c1917" />
      </svg>
      <div v-if="layer === 'front'" class="plate">
        <img v-if="logo && !logoFailed" :src="logo" alt="" draggable="false" @error="logoFailed = true" />
        <svg v-else viewBox="0 0 64 60" width="74"><path d="M32 58C12 43 2 32 2 18A16 16 0 0 1 32 10 16 16 0 0 1 62 18C62 32 52 43 32 58z" fill="var(--hero-from, #0f766e)" /></svg>
      </div>
    </div>
    <div class="glow" aria-hidden="true" />

    <div v-if="!locked" class="hint" aria-hidden="true">
      <svg v-for="i in 2" :key="i" viewBox="0 0 24 12" width="22"><path d="M3 2l9 8 9-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </div>

    <button
      ref="coin" type="button" class="coin" :disabled="locked" :tabindex="celebrate ? -1 : 0"
      :aria-hidden="celebrate || undefined" :aria-label="t(`Poner ${label} en la alcancía`, `Put ${label} in the box`)"
      :style="{ transform: at(x, y, x * 0.14) }"
      @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="cancel" @click="click"
    >
      <span ref="pop" class="pop"><span class="nudge"><span ref="flip" class="flip">
        <GoldCoin :size="COIN" shine>
          <span v-if="engraved" class="engraved"><small>{{ symbol }}</small><span :style="{ fontSize: `${engravedSize}px` }">{{ engraved }}</span></span>
          <template v-else>{{ symbol }}</template>
        </GoldCoin>
      </span></span></span>
    </button>

    <div v-if="burst" class="party" aria-hidden="true">
      <i v-for="(s, i) in sparks" :key="i" class="spark" :style="s" />
      <b v-for="i in celebrate ? 7 : 4" :key="`h${i}`" class="heart" :style="{ '--dx': `${(i % 2 ? 1 : -1) * (14 + i * 11)}px`, '--delay': `${120 + i * 110}ms` }">♥</b>
      <strong v-if="amount > 0" class="plus">+{{ label }}</strong>
    </div>
  </div>
</template>

<style scoped>
.stage { position: relative; width: 300px; height: 356px; margin-inline: auto; user-select: none; -webkit-user-select: none; }

/* Luz: rayos que giran despacio por detrás de todo, y resplandor en la ranura. */
.rays {
  position: absolute; z-index: -1; left: 50%; top: 165px; width: 1300px; height: 1300px; margin: -650px 0 0 -650px; pointer-events: none;
  background: repeating-conic-gradient(rgb(255 240 200 / .17) 0 9deg, transparent 9deg 22.5deg);
  -webkit-mask: radial-gradient(closest-side, #000 8%, rgb(0 0 0 / .5) 38%, transparent 88%);
  mask: radial-gradient(closest-side, #000 8%, rgb(0 0 0 / .5) 38%, transparent 88%);
  opacity: calc(.6 + .4 * var(--p)); transition: opacity .25s; animation: turn 110s linear infinite;
}
.glow {
  position: absolute; z-index: 3; left: 50%; top: 165px; width: 230px; height: 150px; margin: -112px 0 0 -115px; pointer-events: none;
  background: radial-gradient(50% 62% at 50% 76%, rgb(254 240 138 / .95), rgb(251 191 36 / .4) 45%, transparent 72%);
  mix-blend-mode: screen; opacity: calc(.6 * var(--p)); transform: scale(calc(.75 + .25 * var(--p))); transform-origin: 50% 76%; transition: opacity .2s, transform .2s;
}
.burst .glow { animation: flash .9s ease-out forwards; }
.ground {
  position: absolute; z-index: 0; left: 50%; top: 328px; width: 250px; height: 30px; margin-left: -125px;
  background: radial-gradient(closest-side, rgb(0 0 0 / .42), transparent);
}

.box { position: absolute; left: 40px; top: 150px; width: 220px; height: 196px; transform-origin: 50% 100%; pointer-events: none; }
.box.back { z-index: 1; }
/* Todo lo que está por delante de la ranura tapa a la moneda cuando cae. */
.box.front { z-index: 3; clip-path: inset(15px -10px -10px); }
.plate { position: absolute; inset: 54px 32px 8px; display: grid; place-items: center; }
/* multiply: el fondo blanco del logo se funde con la alcancía, como si estuviera impreso. */
.plate img { max-width: 100%; max-height: 132px; mix-blend-mode: multiply; }

.coin { position: absolute; z-index: 4; left: 108px; top: 8px; width: 84px; height: 84px; border-radius: 9999px; touch-action: none; cursor: grab; }
.coin:focus-visible { outline: 3px solid #fff; outline-offset: 5px; }
.drag .coin { cursor: grabbing; }
.falling .coin, .inside .coin { z-index: 2; }
.inside .coin { visibility: hidden; }
.coin:disabled { cursor: default; }
.engraved { display: grid; justify-items: center; line-height: 1; transform: translateY(-3px); }
.engraved small { font-size: 14px; line-height: 1; opacity: .8; }
.pop, .nudge, .flip { display: block; border-radius: inherit; }
.flip { height: 84px; border-radius: 9999px; box-shadow: 0 4px 0 #92400e, 0 16px 26px rgb(0 0 0 / .35); transition: box-shadow .2s; }
.drag .flip { box-shadow: 0 4px 0 #92400e, 0 26px 34px rgb(0 0 0 / .32); }
.falling .flip { box-shadow: 0 4px 0 #92400e; }
/* Cada tanto la moneda amaga a bajar: muestra el gesto sin explicarlo. */
.idle:not(.locked) .nudge { animation: nudge 3.6s ease-in-out 1.6s infinite; }

.hint { position: absolute; z-index: 2; left: 0; right: 0; top: 110px; display: grid; justify-items: center; gap: 3px; transition: opacity .2s; }
.hint svg { animation: hint 1.8s ease-in-out infinite; }
.hint svg:last-child { animation-delay: .18s; }
.drag .hint { opacity: 0; }

.party { position: absolute; z-index: 5; left: 50%; top: 163px; pointer-events: none; }
.spark {
  position: absolute; width: var(--size); height: var(--size); margin: calc(var(--size) / -2); border-radius: 9999px; opacity: 0;
  background: radial-gradient(circle at 35% 30%, #fffbeb, #fbbf24 70%); animation: spark 1.05s cubic-bezier(.15, .75, .35, 1) var(--delay) forwards;
}
.heart { position: absolute; margin-left: -9px; color: #fff; font-size: 20px; line-height: 1; opacity: 0; animation: heart 1.5s ease-out var(--delay) forwards; }
.plus {
  position: absolute; left: 0; top: -44px; font-family: var(--font-display); font-size: 30px; font-weight: 800; color: #fde68a; white-space: nowrap;
  text-shadow: 0 2px 12px rgb(0 0 0 / .45); opacity: 0; transform: translate(-50%, 24px); animation: plus 1.7s ease-out .1s forwards;
}

@keyframes turn { to { transform: rotate(360deg); } }
@keyframes flash { 0% { opacity: .6; transform: scale(1); } 18% { opacity: 1; transform: scale(1.5); } 100% { opacity: .25; transform: scale(1); } }
@keyframes nudge { 0%, 55%, 100% { transform: none; } 68% { transform: translateY(18px); } 80% { transform: translateY(-3px); } 88% { transform: translateY(5px); } }
@keyframes hint { 0%, 100% { opacity: .2; transform: translateY(-3px); } 45% { opacity: .9; transform: translateY(3px); } }
@keyframes spark { 0% { opacity: 1; transform: none; } 65% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(.35); } }
@keyframes heart { 0% { opacity: 0; transform: scale(.4); } 20% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--dx), -135px) scale(1.15); } }
@keyframes plus { 18% { opacity: 1; transform: translate(-50%, -6px) scale(1.08); } 70% { opacity: 1; transform: translate(-50%, -22px); } 100% { opacity: 0; transform: translate(-50%, -44px); } }
@media (prefers-reduced-motion: reduce) {
  .rays, .idle:not(.locked) .nudge, .hint svg { animation: none; }
  .party { display: none; }
}
</style>
