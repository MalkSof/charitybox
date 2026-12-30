<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { fmtMoney, pct } from '../lib/format'
import { t } from '../lib/i18n'
import { onVisible } from '../lib/motion'

const props = defineProps({ raised: Number, goal: [Number, String], donors: Number, currency: { type: String, default: 'ARS' }, other: { type: Array, default: () => [] } })
const percent = computed(() => pct(props.raised, props.goal))

// La barra se llena al entrar en pantalla.
const root = ref(null)
const visible = ref(false)
let stop = null
onMounted(() => (stop = onVisible(root.value, () => (visible.value = true))))
onUnmounted(() => stop?.())
</script>

<template>
  <div ref="root">
    <div class="flex items-baseline justify-between gap-2 text-sm">
      <span class="text-lg font-bold text-stone-900">{{ fmtMoney(raised, currency) }}<span v-for="o in other" :key="o.currency" class="text-sm font-semibold text-stone-600"> + {{ fmtMoney(o.amount, o.currency) }}</span></span>
      <span v-if="goal" class="text-stone-500">{{ t('de', 'of') }} {{ fmtMoney(goal, currency) }}</span>
    </div>
    <div v-if="goal" class="mt-2 h-2.5 overflow-hidden rounded-full bg-stone-100">
      <div class="h-full rounded-full bg-brand transition-[width] duration-1000 ease-out motion-reduce:transition-none" :style="{ width: (visible ? percent : 0) + '%' }" />
    </div>
    <p class="mt-1.5 text-xs text-stone-500">
      <template v-if="goal">{{ percent }}% {{ t('de la meta', 'of goal') }} · </template>{{ donors || 0 }} {{ donors === 1 ? t('aporte', 'gift') : t('aportes', 'gifts') }}
    </p>
  </div>
</template>
