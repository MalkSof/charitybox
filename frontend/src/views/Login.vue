<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../lib/api'
import { login } from '../lib/auth'
import BrandMark from '../components/BrandMark.vue'

const router = useRouter()
const route = useRoute()
const form = reactive({ email: '', password: '' })
const error = ref('')
const sending = ref(false)

async function submit() {
  error.value = ''
  sending.value = true
  try {
    const res = await api('/auth/login', { method: 'POST', body: form })
    await login(res.token)
    const next = typeof route.query.next === 'string' && route.query.next.startsWith('/') && !route.query.next.startsWith('//') ? route.query.next : '/panel'
    router.push(next)
  } catch (e) {
    error.value = e.errors?.email?.[0] || e.message
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="grid min-h-screen place-items-center px-4">
    <div class="w-full max-w-sm">
      <div class="mb-6 flex justify-center"><BrandMark /></div>
      <form class="card space-y-4 !p-7" @submit.prevent="submit">
        <h1 class="text-2xl font-extrabold">Ingresar</h1>
        <div>
          <label class="label" for="email">Email</label>
          <input id="email" v-model="form.email" type="email" class="input" required autocomplete="email" />
        </div>
        <div>
          <label class="label" for="pw">Contraseña</label>
          <input id="pw" v-model="form.password" type="password" class="input" required autocomplete="current-password" />
        </div>
        <p v-if="error" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
        <button class="btn-primary w-full !bg-teal-700 py-3" :disabled="sending">{{ sending ? 'Ingresando…' : 'Ingresar' }}</button>
        <p class="text-center text-sm text-stone-500">¿No tenés cuenta? <RouterLink to="/registro" class="font-semibold text-teal-700">Creá tu alcancía</RouterLink></p>
      </form>
    </div>
  </div>
</template>
