<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../lib/api'
import { login } from '../lib/auth'
import { toSlug } from '../lib/slug'
import { BASE_DOMAIN, SUBDOMAINS } from '../lib/tenant'
import BrandMark from '../components/BrandMark.vue'

const router = useRouter()
const form = reactive({ organization_name: '', slug: '', name: '', email: '', password: '', password_confirmation: '' })
const errors = ref({})
const error = ref('')
const sending = ref(false)
const slugTouched = ref(false)
const availability = ref(null)
let t = null

watch(() => form.organization_name, (v) => { if (!slugTouched.value) form.slug = toSlug(v) })
watch(() => form.slug, (v) => {
  clearTimeout(t)
  availability.value = null
  if (v.length < 3) return
  t = setTimeout(async () => {
    availability.value = await api(`/slug-availability?slug=${encodeURIComponent(v)}`).catch(() => null)
  }, 350)
})
// Si viene de la portada, ya escribió el nombre de su institución.
const { nombre } = useRoute().query
if (typeof nombre === 'string') form.organization_name = nombre.slice(0, 120)

const slugOk = computed(() => availability.value?.available)

async function submit() {
  errors.value = {}
  error.value = ''
  sending.value = true
  try {
    const res = await api('/auth/register', { method: 'POST', body: { ...form, slug: form.slug || null } })
    await login(res.token)
    router.push(`/panel/${res.organization.slug}/mercadopago?bienvenida=1`)
  } catch (e) {
    errors.value = e.errors
    error.value = Object.keys(e.errors).length ? '' : e.message
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="grid min-h-screen place-items-center px-4 py-10">
    <div class="w-full max-w-lg">
      <div class="mb-6 flex justify-center"><BrandMark /></div>
      <form class="card space-y-4 !p-7" @submit.prevent="submit">
        <div>
          <h1 class="text-2xl font-extrabold">Creá la alcancía de tu institución</h1>
          <p class="mt-1 text-sm text-stone-500">Gratis. En menos de 2 minutos.</p>
        </div>
        <div>
          <label class="label" for="org">Nombre de la institución</label>
          <input id="org" v-model="form.organization_name" class="input" required maxlength="120" placeholder="Ej: Jabad Belgrano" />
          <p v-if="errors.organization_name" class="error">{{ errors.organization_name[0] }}</p>
        </div>
        <div>
          <label class="label" for="slug">Tu dirección</label>
          <div class="flex items-center overflow-hidden rounded-xl border border-stone-300 bg-white focus-within:ring-2 focus-within:ring-teal-600/20">
            <span v-if="!SUBDOMAINS" class="shrink-0 bg-stone-50 px-3 py-2.5 text-sm text-stone-500">{{ BASE_DOMAIN }}/i/</span>
            <input id="slug" v-model="form.slug" class="min-w-0 flex-1 px-3.5 py-2.5 text-sm outline-none" maxlength="63" @input="slugTouched = true" />
            <span v-if="SUBDOMAINS" class="shrink-0 bg-stone-50 px-3 py-2.5 text-sm text-stone-500">.{{ BASE_DOMAIN }}</span>
          </div>
          <p v-if="errors.slug" class="error">{{ errors.slug[0] }}</p>
          <p v-else-if="availability" class="mt-1 text-xs" :class="slugOk ? 'text-emerald-600' : 'text-red-600'">
            {{ slugOk ? '✓ Disponible' : availability.valid ? 'Ya está en uso' : 'Solo minúsculas, números y guiones' }}
          </p>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="name">Tu nombre</label>
            <input id="name" v-model="form.name" class="input" required maxlength="120" autocomplete="name" />
            <p v-if="errors.name" class="error">{{ errors.name[0] }}</p>
          </div>
          <div>
            <label class="label" for="email">Email</label>
            <input id="email" v-model="form.email" type="email" class="input" required autocomplete="email" />
            <p v-if="errors.email" class="error">{{ errors.email[0] }}</p>
          </div>
          <div>
            <label class="label" for="pw">Contraseña</label>
            <input id="pw" v-model="form.password" type="password" class="input" required minlength="12" autocomplete="new-password" />
          </div>
          <div>
            <label class="label" for="pw2">Repetila</label>
            <input id="pw2" v-model="form.password_confirmation" type="password" class="input" required autocomplete="new-password" />
          </div>
        </div>
        <p class="-mt-2 text-xs text-stone-500">Mínimo 12 caracteres, con mayúsculas, minúsculas y números.</p>
        <p v-if="errors.password" class="error">{{ errors.password[0] }}</p>
        <p v-if="error" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
        <button class="btn-primary w-full !bg-teal-700 py-3" :disabled="sending">{{ sending ? 'Creando…' : 'Crear alcancía gratis' }}</button>
        <p class="text-center text-sm text-stone-500">¿Ya tenés cuenta? <RouterLink to="/ingresar" class="font-semibold text-teal-700">Ingresá</RouterLink></p>
      </form>
    </div>
  </div>
</template>
