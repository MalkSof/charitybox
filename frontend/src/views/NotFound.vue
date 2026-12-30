<script setup>
import { t } from '../lib/i18n'
import { BASE_DOMAIN } from '../lib/tenant'
defineProps({ message: { type: String, default: ''  } })
</script>

<template>
  <div class="grid min-h-screen place-items-center p-6 text-center">
    <div>
      <p class="text-6xl font-black text-stone-200">404</p>
      <p class="mt-2 text-stone-600">{{ message || t('No encontramos esta página.', 'We couldn’t find this page.') }}</p>
      <a :href="`https://${BASE_DOMAIN}`" class="btn-ghost mt-6">{{ t('Ir a CharityBox', 'Go to CharityBox') }}</a>
    </div>
  </div>
</template>
