<script setup>
import { HOME } from '../lib/i18n'
// light: para usar sobre el fondo de color de la alcancía.
defineProps({ light: Boolean })
</script>

<template>
  <RouterLink :to="HOME" class="flex items-center gap-2 font-bold" :class="light ? 'text-white' : 'text-stone-900'">
    <img src="/icon.svg" alt="" class="h-8 w-8 rounded-lg" :class="light && 'ring-1 ring-white/30'" />
    <span>Charity<span :class="!light && 'text-teal-700'">Box</span></span>
  </RouterLink>
</template>
