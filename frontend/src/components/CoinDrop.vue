<script setup>
// El acto de donar: una moneda que se desliza hasta la ranura de la alcancía.
// Emite "drop" al soltarla sobre la alcancía (o al tocarla / Enter). Quien lo usa decide si
// corresponde y llama a play() (cae adentro) o a reset() (vuelve a su lugar).
import { computed, onMounted, ref } from 'vue'
import { fmtMoney } from '../lib/format'

const props = defineProps({
  amount: { type: Number, default: 0 },
  disabled: Boolean,
  /** Pantalla de gracias: la moneda cae sola y salen corazones */
  celebrate: Boolean,
  /** Alcancía blanca, para ponerla sobre el color de la institución */
  light: Boolean,
})
const emit = defineEmits(['drop'])

// Medidas en px dentro del escenario (ver estilos): la moneda mide 72 y arranca en top 8;
// la ranura está en y = 154.
const ABOVE_SLOT = 74
const INSIDE = 150

const coin = ref(null)
const boxBack = ref(null)
const boxFront = ref(null)
const x = ref(0)
const y = ref(0)
const state = ref('idle') // idle | drag | falling | inside
const hearts = ref(false)
let start = null
let moved = false

const label = computed(() => (props.amount > 0 ? fmtMoney(props.amount) : '$'))
const labelSize = computed(() => (label.value.length > 10 ? 10 : label.value.length > 7 ? 12 : 15))
const near = computed(() => state.value === 'drag' && y.value > 45 && Math.abs(x.value) < 90)
const locked = computed(() => props.disabled || props.celebrate || ['falling', 'inside'].includes(state.value))

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const at = (dx, dy) => `translate(${dx}px, ${dy}px)`

// La donación nunca debe quedar trabada por una animación (ej. pestaña en segundo plano).
function animate(el, frames, options) {
  const done = el.animate(frames, options).finished.catch(() => {})
  return Promise.race([done, new Promise((r) => setTimeout(r, options.duration + 300))])
}

function down(e) {
  moved = false
  if (locked.value || (e.pointerType === 'mouse' && e.button !== 0)) return
  start = { x: e.clientX, y: e.clientY }
  coin.value.setPointerCapture(e.pointerId)
  state.value = 'drag'
}

function move(e) {
  if (!start) return
  x.value = Math.max(-130, Math.min(130, e.clientX - start.x))
  y.value = Math.max(-8, Math.min(110, e.clientY - start.y))
  if (Math.hypot(x.value, y.value) > 6) moved = true
}

function up() {
  if (!start) return
  start = null
  setTimeout(() => (moved = false)) // después del click que dispara el arrastre
  if (near.value) emit('drop')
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
  const from = at(x.value, y.value)
  if (!reducedMotion()) {
    state.value = 'drag'
    await animate(coin.value, [{ transform: from }, { transform: at(0, ABOVE_SLOT) }], { duration: 260, easing: 'ease-out', fill: 'forwards' })
    state.value = 'falling' // pasa por detrás del frente de la alcancía
    await animate(coin.value, [{ transform: at(0, ABOVE_SLOT) }, { transform: at(0, INSIDE) }], { duration: 420, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' })
  }
  state.value = 'inside'
  x.value = 0
  y.value = INSIDE
  coin.value.getAnimations().forEach((a) => a instanceof CSSAnimation || a.cancel())
  navigator.vibrate?.(30)
  if (!reducedMotion()) {
    hearts.value = true
    const shake = [0, -3, 3, -2, 1, 0].map((d) => ({ transform: `rotate(${d}deg)` }))
    await Promise.all([boxBack, boxFront].map((b) => animate(b.value, shake, { duration: 450, easing: 'ease-out' })))
  }
}

function reset() {
  hearts.value = false
  state.value = 'idle'
  x.value = 0
  y.value = 0
}

onMounted(() => props.celebrate && play())
defineExpose({ play, reset })
</script>

<template>
  <div class="stage" :class="{ near, light }">
    <svg v-for="layer in ['back', 'front']" :key="layer" :ref="(el) => (layer === 'back' ? (boxBack = el) : (boxFront = el))"
      class="box" :class="layer" viewBox="0 0 200 130" width="200" height="130" aria-hidden="true">
      <rect x="18" y="22" width="164" height="106" rx="16" class="paint" />
      <rect x="18" y="22" width="164" height="16" fill="#000" opacity=".16" />
      <rect x="8" y="0" width="184" height="30" rx="11" class="paint" />
      <rect x="8" y="0" width="184" height="30" rx="11" fill="#fff" opacity=".16" />
      <rect x="52" y="10" width="96" height="9" rx="4.5" fill="#1c1917" opacity=".85" />
      <path class="heart" d="M100 104c-17-11-25-19-25-29a13 13 0 0 1 25-6 13 13 0 0 1 25 6c0 10-8 18-25 29z" />
    </svg>

    <button
      ref="coin" type="button" class="coin" :class="state" :disabled="locked" :tabindex="celebrate ? -1 : 0"
      :aria-hidden="celebrate || undefined" :aria-label="`Poner ${label} en la alcancía`"
      :style="{ transform: `translate(${x}px, ${y}px)` }"
      @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="cancel" @click="click"
    >
      <span class="face" :style="{ fontSize: `${labelSize}px` }">{{ label }}</span>
    </button>

    <div v-if="hearts" class="hearts" aria-hidden="true">
      <span v-for="i in celebrate ? 9 : 5" :key="i" :style="{ '--dx': `${(i % 2 ? 1 : -1) * (8 + i * 9)}px`, '--delay': `${i * 70}ms` }">♥</span>
    </div>
  </div>
</template>

<style scoped>
.stage { position: relative; height: 270px; overflow: hidden; user-select: none; }
.box { position: absolute; left: calc(50% - 100px); top: 140px; transform-origin: 50% 100%; pointer-events: none; }
.box.back { z-index: 1; }
/* El corazón se ve a través de las dos capas: va opaco para que no se note el empalme. */
.paint { fill: var(--color-brand); }
.heart { fill: #fff; }
.light .paint { fill: #fff; }
.light .heart { fill: var(--color-brand); }
.light .hearts span { color: #fff; }
.light .coin:focus-visible { outline-color: #fff; }
/* Todo lo que está por delante de la ranura tapa a la moneda cuando cae. */
.box.front { z-index: 3; clip-path: inset(14px 0 0 0); }

.coin {
  position: absolute; z-index: 4; left: calc(50% - 36px); top: 8px; width: 72px; height: 72px;
  border-radius: 9999px; touch-action: none; cursor: grab; transition: transform .3s ease-out;
}
.coin:focus-visible { outline: 3px solid var(--color-brand); outline-offset: 3px; }
.coin.drag { cursor: grabbing; transition: none; }
.coin.falling, .coin.inside { z-index: 2; transition: none; }
.coin.inside { visibility: hidden; }
.coin:disabled { cursor: default; }
.coin.idle:disabled { opacity: .45; }

.face {
  display: grid; place-items: center; width: 100%; height: 100%; border-radius: inherit;
  font-weight: 800; color: #713f12; white-space: nowrap;
  background: radial-gradient(circle at 32% 26%, #fef3c7, #fbbf24 48%, #d97706);
  box-shadow: inset 0 0 0 4px #f59e0b, inset 0 0 0 5px #fde68a, 0 6px 14px rgb(120 53 15 / .28);
}
.coin.idle:not(:disabled) .face { animation: invite 1.6s ease-in-out 1s 3; }
.box.front { transition: filter .15s; }
.near .box { filter: brightness(1.12); }

.hearts { position: absolute; z-index: 5; left: 50%; top: 140px; pointer-events: none; }
.hearts span {
  position: absolute; color: #e11d48; font-size: 18px; opacity: 0;
  animation: rise 1.3s ease-out var(--delay) forwards;
}
@keyframes invite { 50% { transform: translateY(14px); } }
@keyframes rise {
  15% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--dx), -115px) scale(1.25); }
}
@media (prefers-reduced-motion: reduce) {
  .coin { transition: none; }
  .coin.idle:not(:disabled) .face { animation: none; }
}
</style>
