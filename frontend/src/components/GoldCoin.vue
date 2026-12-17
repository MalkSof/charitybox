<script setup>
// Moneda dorada con canto estriado. El contenido (monto, inicial, corazón) va grabado en el centro.
defineProps({ size: { type: Number, default: 48 }, shine: Boolean, spin: Boolean })
</script>

<template>
  <span class="gold" :class="{ shine, spin }" :style="{ '--s': `${size}px` }">
    <span class="disc"><slot>♥</slot></span>
  </span>
</template>

<style scoped>
.gold {
  position: relative; display: inline-grid; flex-shrink: 0; width: var(--s); height: var(--s); overflow: hidden;
  padding: calc(var(--s) * .065); border-radius: 9999px;
  background: repeating-conic-gradient(#b45309 0 3deg, #fbbf24 3deg 7.5deg);
}
.disc {
  display: grid; place-items: center; border-radius: inherit; white-space: nowrap;
  font-family: var(--font-display); font-weight: 800; font-size: calc(var(--s) * .36); line-height: 1; color: #78350f;
  text-shadow: 0 1px 0 rgb(255 251 235 / .75);
  background: radial-gradient(circle at 32% 24%, #fffbeb, #fde68a 26%, #fbbf24 62%, #e08a0b);
  box-shadow: inset 0 0 0 calc(var(--s) * .022) #fef3c7, inset 0 0 0 calc(var(--s) * .045) rgb(180 83 9 / .55),
    inset 0 calc(var(--s) * -.06) calc(var(--s) * .1) rgb(146 64 14 / .35);
}
.shine::after {
  content: ''; position: absolute; inset: -20%; transform: translateX(-110%) rotate(20deg);
  background: linear-gradient(90deg, transparent 38%, rgb(255 255 255 / .75) 50%, transparent 62%);
  animation: shine 4.5s ease-in-out 1.2s infinite;
}
.spin { animation: spin 1.5s cubic-bezier(.45, 0, .55, 1) infinite; }
@keyframes shine { 0% { transform: translateX(-110%) rotate(20deg); } 28%, 100% { transform: translateX(110%) rotate(20deg); } }
@keyframes spin { to { transform: rotateY(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .shine::after { display: none; }
  .spin { animation: none; }
}
</style>
