<script setup>
import { computed } from 'vue'
import { fmtMoney, pct } from '../lib/format'

const props = defineProps({ raised: Number, goal: [Number, String], donors: Number })
const percent = computed(() => pct(props.raised, props.goal))
</script>

<template>
  <div>
    <div class="flex items-baseline justify-between gap-2 text-sm">
      <span class="text-lg font-bold text-stone-900">{{ fmtMoney(raised) }}</span>
      <span v-if="goal" class="text-stone-500">de {{ fmtMoney(goal) }}</span>
    </div>
    <div v-if="goal" class="mt-2 h-2.5 overflow-hidden rounded-full bg-stone-100">
      <div class="h-full rounded-full bg-brand transition-all duration-700" :style="{ width: percent + '%' }" />
    </div>
    <p class="mt-1.5 text-xs text-stone-500">
      <template v-if="goal">{{ percent }}% de la meta · </template>{{ donors || 0 }} {{ donors === 1 ? 'aporte' : 'aportes' }}
    </p>
  </div>
</template>
