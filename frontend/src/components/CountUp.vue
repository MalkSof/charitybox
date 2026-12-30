<script setup>
// Número que sube desde cero la primera vez que se ve.
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { fmtNumber } from '../lib/format'
import { onVisible, reducedMotion } from '../lib/motion'

const props = defineProps({ value: { type: Number, default: 0 }, format: { type: Function, default: fmtNumber } })
const el = ref(null)
const shown = ref(0)
let stop = null
let frame = 0

onMounted(() => {
  if (reducedMotion()) return (shown.value = props.value)
  stop = onVisible(el.value, () => {
    const begin = performance.now()
    const tick = (t) => {
      const p = Math.min(1, Math.max(0, (t - begin) / 1200))
      shown.value = p === 1 ? props.value : Math.round(props.value * (1 - (1 - p) ** 4))
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  })
})
onUnmounted(() => {
  stop?.()
  cancelAnimationFrame(frame)
})
watch(() => props.value, (v) => (shown.value = v))
</script>

<template>
  <span ref="el" class="tabular-nums"><span aria-hidden="true">{{ format(shown) }}</span><span class="sr-only">{{ format(value) }}</span></span>
</template>
