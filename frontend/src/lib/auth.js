import { reactive } from 'vue'
import { api, tokenStore } from './api'

export const auth = reactive({
  user: null,
  organizations: [],
  loaded: false,
})

export async function loadMe(force = false) {
  if (!tokenStore.get()) {
    auth.user = null
    auth.organizations = []
    auth.loaded = true
    return null
  }
  if (auth.loaded && auth.user && !force) return auth.user
  try {
    const me = await api('/me')
    auth.user = me.user
    auth.organizations = me.organizations
  } catch {
    auth.user = null
  }
  auth.loaded = true
  return auth.user
}

export async function login(token) {
  tokenStore.set(token)
  auth.loaded = false
  return loadMe(true)
}

export async function logout() {
  try { await api('/auth/logout', { method: 'POST' }) } catch { /* ignore */ }
  tokenStore.clear()
  auth.user = null
  auth.organizations = []
}

export function orgBySlug(slug) {
  return auth.organizations.find((o) => o.slug === slug)
}

export function can(slug, permission) {
  return !!orgBySlug(slug)?.can?.includes(permission)
}
