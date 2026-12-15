<script setup>
import { BASE_DOMAIN } from '../lib/tenant'
defineProps({ message: { type: String, default: 'No encontramos esta página.' } })
</script>

<template>
  <div class="grid min-h-screen place-items-center p-6 text-center">
    <div>
      <p class="text-6xl font-black text-stone-200">404</p>
      <p class="mt-2 text-stone-600">{{ message }}</p>
      <a :href="`https://${BASE_DOMAIN}`" class="btn-ghost mt-6">Ir a CharityBox</a>
    </div>
  </div>
</template>
