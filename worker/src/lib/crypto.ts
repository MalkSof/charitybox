import { HTTPException } from 'hono/http-exception'
const enc = new TextEncoder()
const dec = new TextDecoder()

export const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export const b64url = (buf: ArrayBuffer | Uint8Array) => b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n))

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(input))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function timingSafeEqual(a: string, b: string): boolean {
  const x = enc.encode(a)
  const y = enc.encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

// --- Contraseñas: PBKDF2-SHA256 (Workers admite hasta 100.000 iteraciones) ---
const PBKDF2_ITERATIONS = 100_000

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return new Uint8Array(bits)
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS)
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(hash)}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, iter, salt, hash] = stored.split('$')
  if (algo !== 'pbkdf2_sha256' || !iter || !salt || !hash) return false
  const computed = await pbkdf2(password, unb64(salt), Number(iter))
  return timingSafeEqual(b64(computed), hash)
}

// --- Cifrado de secretos en reposo: AES-256-GCM ---
// ENCRYPTION_KEY: 32 bytes en base64, o una frase secreta larga (≥ 32 caracteres) de la que se
// deriva la clave con SHA-256. Así se puede cargar a mano desde el panel de Cloudflare.
async function aesKey(secret: string): Promise<CryptoKey> {
  if (!secret || secret.length < 32) {
    throw new HTTPException(503, { message: 'Falta configurar ENCRYPTION_KEY en Cloudflare (mínimo 32 caracteres).' })
  }
  let raw: Uint8Array
  try {
    raw = unb64(secret)
  } catch {
    raw = new Uint8Array(0)
  }
  if (raw.length !== 32) raw = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)))
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function encrypt(plain: string, secret: string): Promise<string> {
  const iv = randomBytes(12)
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), enc.encode(plain))
  return `v1:${b64(iv)}:${b64(ct)}`
}

export async function decrypt(payload: string, secret: string): Promise<string> {
  const [v, iv, ct] = payload.split(':')
  if (v !== 'v1' || !iv || !ct) throw new Error('Formato de cifrado inválido')
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(secret), unb64(ct))
  return dec.decode(pt)
}

export async function hmacSha256Hex(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
