<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { auth, loadMe, logout } from '../../lib/auth'
import { LOGIN, t } from '../../lib/i18n'
import BrandMark from '../../components/BrandMark.vue'
import LangSwitch from '../../components/LangSwitch.vue'

const router = useRouter()
onMounted(async () => {
  await loadMe(true)
  if (auth.organizations.length === 1) router.replace(`/panel/${auth.organizations[0].slug}`)
})
async function salir() { await logout(); router.push(LOGIN) }
</script>

<template>
  <div class="mx-auto max-w-xl px-4 py-10">
    <div class="mb-8 flex items-center justify-between"><BrandMark /><div class="flex items-center gap-4 text-sm text-stone-500"><LangSwitch class="hover:underline" /><button @click="salir">{{ t('Salir', 'Sign out') }}</button></div></div>
    <h1 class="text-2xl font-extrabold">{{ t('Tus instituciones', 'Your organizations') }}</h1>
    <div class="mt-5 space-y-3">
      <RouterLink v-for="o in auth.organizations" :key="o.slug" :to="`/panel/${o.slug}`" class="card flex items-center justify-between hover:shadow-md">
        <div><p class="font-bold">{{ o.name }}</p><p class="text-xs text-stone-500">{{ o.public_url }}</p></div>
        <span class="text-stone-400">→</span>
      </RouterLink>
      <p v-if="!auth.organizations.length" class="card text-stone-600">{{ t('Todavía no formás parte de ninguna institución. Pedile al dueño que te sume con tu email.', 'You’re not part of any organization yet. Ask the owner to add you with your email.') }}</p>
      <RouterLink v-if="auth.user?.is_superadmin" to="/admin" class="btn-ghost w-full">{{ t('Admin de la plataforma', 'Platform admin') }}</RouterLink>
    </div>
  </div>
</template>
