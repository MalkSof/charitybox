<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../../lib/api'
import { t } from '../../lib/i18n'

const route = useRoute()
const slug = route.params.slug
const members = ref([])
const form = reactive({ email: '', role: 'admin' })
const error = ref('')
const ROLES = { owner: t('Dueño', 'Owner'), admin: t('Administrador', 'Administrator'), viewer: t('Solo consulta', 'View only') }

async function load() { members.value = (await api(`/organizations/${slug}/members`)).data }
onMounted(load)

async function add() {
  error.value = ''
  try {
    await api(`/organizations/${slug}/members`, { method: 'POST', body: form })
    form.email = ''
    load()
  } catch (e) { error.value = e.errors?.email?.[0] || e.message }
}
async function remove(m) {
  if (!confirm(t(`¿Quitar a ${m.name} del equipo?`, `Remove ${m.name} from the team?`))) return
  try { await api(`/organizations/${slug}/members/${m.id}`, { method: 'DELETE' }); load() } catch (e) { error.value = e.message }
}
</script>

<template>
  <div class="max-w-2xl space-y-6">
    <div><h1 class="text-2xl font-extrabold">{{ t('Equipo', 'Team') }}</h1><p class="text-stone-500">{{ t('Las personas tienen que tener una cuenta en CharityBox para sumarlas.', 'People need a CharityBox account before you can add them.') }}</p></div>
    <form class="card flex flex-wrap gap-2" @submit.prevent="add">
      <input v-model="form.email" type="email" class="input min-w-0 flex-1" :placeholder="t('email@ejemplo.com', 'email@example.com')" required />
      <select v-model="form.role" class="input w-auto"><option value="admin">{{ ROLES.admin }}</option><option value="viewer">{{ ROLES.viewer }}</option></select>
      <button class="btn-primary">{{ t('Sumar', 'Add') }}</button>
      <p v-if="error" class="error w-full">{{ error }}</p>
    </form>
    <ul class="card divide-y divide-stone-100 !p-0">
      <li v-for="m in members" :key="m.id" class="flex items-center justify-between gap-3 px-5 py-3">
        <div class="min-w-0"><p class="font-medium">{{ m.name }}</p><p class="truncate text-xs text-stone-500">{{ m.email }}</p></div>
        <div class="flex items-center gap-3">
          <span class="text-sm text-stone-600">{{ ROLES[m.role] }}</span>
          <button v-if="m.role !== 'owner'" class="text-sm text-red-600" @click="remove(m)">{{ t('Quitar', 'Remove') }}</button>
        </div>
      </li>
    </ul>
  </div>
</template>
