import type { Env } from '../env'
import { one, run } from './db'
import { now } from './util'

/**
 * Logos: en R2 si el bucket está configurado; si no, en D1. El panel los achica antes de subirlos y
 * el límite es 1 MB, así que entran cómodos en una fila de D1 (máximo 2 MB).
 */
export async function putLogo(env: Env, key: string, bytes: Uint8Array, mime: string) {
  if (env.LOGOS) await env.LOGOS.put(key, bytes, { httpMetadata: { contentType: mime } })
  else await run(env, 'INSERT INTO logos (key, mime, data, created_at) VALUES (?, ?, ?, ?)', key, mime, bytes, now())
}

export async function getLogo(env: Env, key: string): Promise<{ body: BodyInit; mime: string } | null> {
  const obj = await env.LOGOS?.get(key)
  if (obj) return { body: obj.body, mime: obj.httpMetadata?.contentType ?? 'application/octet-stream' }
  // También con R2 activo: los logos subidos antes de activarlo siguen en D1.
  const row = await one<{ mime: string; data: number[] }>(env, 'SELECT mime, data FROM logos WHERE key = ?', key)
  return row ? { body: new Uint8Array(row.data), mime: row.mime } : null
}

export async function deleteLogo(env: Env, key: string) {
  await env.LOGOS?.delete(key)
  await run(env, 'DELETE FROM logos WHERE key = ?', key)
}
