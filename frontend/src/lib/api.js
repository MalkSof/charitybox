const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/$/, '')
const TOKEN_KEY = 'charitybox_token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  constructor(status, data) {
    super(data?.message || 'Ocurrió un error. Probá de nuevo.')
    this.status = status
    this.errors = data?.errors || {}
  }
}

export async function api(path, { method = 'GET', body, raw = false } = {}) {
  const headers = { Accept: 'application/json' }
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  let payload = body
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  const res = await fetch(`${API_URL}${path}`, { method, headers, body: payload })
  if (raw && res.ok) return res
  const data = res.status === 204 ? null : await res.json().catch(() => null)

  if (res.status === 401 && token) {
    tokenStore.clear()
    if (!location.pathname.startsWith('/ingresar')) location.assign('/ingresar')
  }
  if (!res.ok) throw new ApiError(res.status, data)
  return data
}

/** Descarga un archivo autenticado (ej. export CSV). */
export async function download(path, filename) {
  const res = await api(path, { raw: true })
  const url = URL.createObjectURL(await res.blob())
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  URL.revokeObjectURL(url)
}
