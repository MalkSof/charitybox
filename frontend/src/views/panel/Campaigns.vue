<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../../lib/api'
import { can } from '../../lib/auth'
import ProgressBar from '../../components/ProgressBar.vue'

const route = useRoute()
const slug = route.params.slug
const list = ref([])
const editing = ref(null)
const errors = ref({})
const error = ref('')
const form = reactive({})

const currency = ref('ARS')
let defaults = []
async function load() {
  const res = await api(`/organizations/${slug}/campaigns`)
  list.value = res.data
  currency.value = res.currency
  defaults = res.default_suggested
}
onMounted(load)

function open(c = null) {
  errors.value = {}
  error.value = ''
  Object.assign(form, {
    title: c?.title || '', description: c?.description || '', goal_amount: c?.goal_amount ?? '',
    suggested: (c?.suggested_amounts || defaults).join(', '),
    is_active: c?.is_active ?? true, ends_at: c?.ends_at ? c.ends_at.slice(0, 10) : '', sort_order: c?.sort_order ?? 0,
  })
  editing.value = c || 'new'
}

async function save() {
  const body = {
    title: form.title, description: form.description || null,
    goal_amount: form.goal_amount === '' ? null : Number(form.goal_amount),
    suggested_amounts: form.suggested.split(/[,\s]+/).filter(Boolean).map(Number),
    is_active: form.is_active, ends_at: form.ends_at || null, sort_order: Number(form.sort_order) || 0,
  }
  try {
    if (editing.value === 'new') await api(`/organizations/${slug}/campaigns`, { method: 'POST', body })
    else await api(`/organizations/${slug}/campaigns/${editing.value.id}`, { method: 'PUT', body })
    editing.value = null
    load()
  } catch (e) { errors.value = e.errors; error.value = e.message }
}

async function remove(c) {
  if (!confirm(`¿Eliminar la alcancía "${c.title}"? Las donaciones recibidas se conservan.`)) return
  await api(`/organizations/${slug}/campaigns/${c.id}`, { method: 'DELETE' })
  load()
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div><h1 class="text-2xl font-extrabold">Alcancías</h1><p class="text-stone-500">Cada alcancía es una causa o campaña.</p></div>
      <button v-if="can(slug, 'alcancias.crear')" class="btn-primary" @click="open()">+ Nueva alcancía</button>
    </div>

    <form v-if="editing" class="card space-y-4" @submit.prevent="save">
      <h2 class="font-bold">{{ editing === 'new' ? 'Nueva alcancía' : 'Editar alcancía' }}</h2>
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="sm:col-span-2"><label class="label">Título</label><input v-model="form.title" class="input" required maxlength="120" /><p v-if="errors.title" class="error">{{ errors.title[0] }}</p></div>
        <div class="sm:col-span-2"><label class="label">Descripción</label><textarea v-model="form.description" rows="3" class="input" maxlength="5000" /></div>
        <div><label class="label">Meta en {{ currency }} (opcional)</label><input v-model="form.goal_amount" type="number" min="0" class="input" placeholder="Sin meta" /><p v-if="errors.goal_amount" class="error">{{ errors.goal_amount[0] }}</p></div>
        <div><label class="label">Montos sugeridos en {{ currency }}</label><input v-model="form.suggested" class="input" :placeholder="defaults.join(', ')" /><p v-if="errors.suggested_amounts || errors['suggested_amounts.0']" class="error">Revisá los montos sugeridos.</p></div>
        <div><label class="label">Cierra el (opcional)</label><input v-model="form.ends_at" type="date" class="input" /></div>
        <div><label class="label">Orden</label><input v-model="form.sort_order" type="number" min="0" class="input" /></div>
        <label class="flex items-center gap-2 text-sm"><input v-model="form.is_active" type="checkbox" class="h-4 w-4" /> Visible al público</label>
      </div>
      <p v-if="error && !Object.keys(errors).length" class="error">{{ error }}</p>
      <div class="flex gap-2"><button class="btn-primary">Guardar</button><button type="button" class="btn-ghost" @click="editing = null">Cancelar</button></div>
    </form>

    <div class="grid gap-4 md:grid-cols-2">
      <div v-for="c in list" :key="c.id" class="card">
        <div class="flex items-start justify-between gap-2">
          <div>
            <h3 class="font-bold">{{ c.title }}</h3>
            <p class="text-xs text-stone-500">/a/{{ c.slug }}</p>
          </div>
          <span class="rounded-full px-2 py-0.5 text-xs" :class="c.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-100 text-stone-500'">{{ c.is_active ? 'Activa' : 'Oculta' }}</span>
        </div>
        <div class="mt-4"><ProgressBar :raised="c.raised" :goal="c.goal_amount" :donors="c.donors_count" :currency="currency" :other="c.raised_other" /></div>
        <div class="mt-4 flex gap-2">
          <button v-if="can(slug, 'alcancias.editar')" class="btn-ghost" @click="open(c)">Editar</button>
          <button v-if="can(slug, 'alcancias.eliminar')" class="btn-danger" @click="remove(c)">Eliminar</button>
        </div>
      </div>
    </div>
  </div>
</template>
