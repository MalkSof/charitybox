<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { auth, loadMe, logout } from '../../lib/auth'
import BrandMark from '../../components/BrandMark.vue'

const router = useRouter()
onMounted(async () => {
  await loadMe(true)
  if (auth.organizations.length === 1) router.replace(`/panel/${auth.organizations[0].slug}`)
})
async function salir() { await logout(); router.push('/ingresar') }
</script>

<template>
  <div class="mx-auto max-w-xl px-4 py-10">
    <div class="mb-8 flex items-center justify-between"><BrandMark /><button class="text-sm text-stone-500" @click="salir">Salir</button></div>
    <h1 class="text-2xl font-extrabold">Tus instituciones</h1>
    <div class="mt-5 space-y-3">
      <RouterLink v-for="o in auth.organizations" :key="o.slug" :to="`/panel/${o.slug}`" class="card flex items-center justify-between hover:shadow-md">
        <div><p class="font-bold">{{ o.name }}</p><p class="text-xs text-stone-500">{{ o.public_url }}</p></div>
        <span class="text-stone-400">→</span>
      </RouterLink>
      <p v-if="!auth.organizations.length" class="card text-stone-600">Todavía no formás parte de ninguna institución. Pedile al dueño que te sume con tu email.</p>
      <RouterLink v-if="auth.user?.is_superadmin" to="/admin" class="btn-ghost w-full">Admin de la plataforma</RouterLink>
    </div>
  </div>
</template>
