<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, assetUrl } from '../../lib/api'
import { loadMe } from '../../lib/auth'
import { loadCountries } from '../../lib/countries'
import { makeIcon, prepareLogo } from '../../lib/logo'

const route = useRoute()
const slug = route.params.slug
const form = reactive({ name: '', description: '', primary_color: '#0f766e', contact_email: '', website: '', thank_you_message: '', payment_label: '', country: 'AR' })
const countries = ref([])
const logo = ref(null)
const errors = ref({})
const ok = ref(false)

onMounted(async () => {
  const { organization: o } = await api(`/organizations/${slug}/dashboard`)
  Object.keys(form).forEach((k) => (form[k] = o[k] ?? form[k]))
  logo.value = assetUrl(o.logo_url)
  countries.value = (await loadCountries()).list
})

async function save() {
  errors.value = {}
  ok.value = false
  try {
    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === '' ? null : v]))
    await api(`/organizations/${slug}`, { method: 'PUT', body })
    ok.value = true
    loadMe(true)
  } catch (e) { errors.value = e.errors }
}

async function upload(ev) {
  const file = ev.target.files[0]
  if (!file) return
  const fd = new FormData()
  errors.value = {}
  const prepared = await prepareLogo(file)
  fd.append('logo', prepared)
  const icon = await makeIcon(prepared)
  if (icon) fd.append('icon', icon)
  try {
    logo.value = assetUrl((await api(`/organizations/${slug}/logo`, { method: 'POST', body: fd })).logo_url)
  } catch (e) {
    errors.value = { logo: [e.message], ...e.errors }
  } finally {
    ev.target.value = ''
  }
}
</script>

<template>
  <div class="max-w-2xl space-y-6">
    <div><h1 class="text-2xl font-extrabold">Institución</h1><p class="text-stone-500">Así se ve tu alcancía pública.</p></div>
    <div class="card flex items-center gap-4">
      <img v-if="logo" :src="logo" alt="Logo" class="h-16 w-16 rounded-xl object-contain ring-1 ring-stone-200" />
      <div v-else class="grid h-16 w-16 place-items-center rounded-xl bg-stone-100 text-stone-400">Logo</div>
      <label class="btn-ghost cursor-pointer">Subir logo<input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="upload" /></label>
      <p v-if="errors.logo" class="error">{{ errors.logo[0] }}</p>
    </div>
    <form class="card space-y-4" @submit.prevent="save">
      <div><label class="label">Nombre</label><input v-model="form.name" class="input" required maxlength="120" /><p v-if="errors.name" class="error">{{ errors.name[0] }}</p></div>
      <div><label class="label">Descripción</label><textarea v-model="form.description" rows="3" class="input" maxlength="2000" /></div>
      <div class="grid gap-4 sm:grid-cols-2">
        <div><label class="label">Color principal</label><div class="flex gap-2"><input v-model="form.primary_color" type="color" class="h-11 w-14 rounded-lg border border-stone-300" /><input v-model="form.primary_color" class="input font-mono" maxlength="7" /></div><p v-if="errors.primary_color" class="error">Color inválido</p></div>
        <div><label class="label">Email de contacto</label><input v-model="form.contact_email" type="email" class="input" /></div>
        <div class="sm:col-span-2"><label class="label">Sitio web</label><input v-model="form.website" type="url" class="input" placeholder="https://" /><p v-if="errors.website" class="error">{{ errors.website[0] }}</p></div>
        <div v-if="countries.length" class="sm:col-span-2">
          <label class="label" for="country">País</label>
          <select id="country" v-model="form.country" class="input"><option v-for="c in countries" :key="c.code" :value="c.code">{{ c.name }}</option></select>
          <p class="mt-1 text-sm text-stone-500">Define cómo se cobra: MercadoPago es solo para Argentina. Se puede cambiar mientras no haya donaciones.</p>
          <p v-if="errors.country" class="error">{{ errors.country[0] }}</p>
        </div>
        <div class="sm:col-span-2"><label class="label">Mensaje de agradecimiento</label><input v-model="form.thank_you_message" class="input" maxlength="500" placeholder="¡Todá rabá por tu tzedaká!" /></div>
        <div class="sm:col-span-2">
          <label class="label" for="payment-label">Nombre de las donaciones en MercadoPago o Stripe</label>
          <input id="payment-label" v-model="form.payment_label" class="input" maxlength="60" :placeholder="`Ej: Pushke ${form.name}`" />
          <p class="mt-1 text-sm text-stone-500">Con este nombre te llega cada donación, para distinguirla del resto de tus cobros. También lo ve el donante al pagar.</p>
          <p v-if="errors.payment_label" class="error">{{ errors.payment_label[0] }}</p>
        </div>
      </div>
      <div class="flex items-center gap-3"><button class="btn-primary">Guardar</button><span v-if="ok" class="text-sm text-emerald-700">✓ Guardado</span></div>
    </form>
  </div>
</template>
