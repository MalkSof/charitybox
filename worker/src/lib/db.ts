import type { Env } from '../env'

export type Row = Record<string, any>

/** Helpers mínimos sobre D1. Todo con parámetros enlazados: nunca concatenar input en SQL. */
export const one = <T = Row>(env: Env, sql: string, ...params: unknown[]) =>
  env.DB.prepare(sql).bind(...params).first<T>()

export const all = async <T = Row>(env: Env, sql: string, ...params: unknown[]) =>
  (await env.DB.prepare(sql).bind(...params).all<T>()).results

export const run = (env: Env, sql: string, ...params: unknown[]) => env.DB.prepare(sql).bind(...params).run()

export const stmt = (env: Env, sql: string, ...params: unknown[]) => env.DB.prepare(sql).bind(...params)

/** Arma un UPDATE solo con columnas de una whitelist. */
export function updateSet(data: Record<string, unknown>, allowed: string[]): { sql: string; params: unknown[] } {
  const cols = Object.keys(data).filter((k) => allowed.includes(k) && data[k] !== undefined)
  return { sql: cols.map((c) => `${c} = ?`).join(', '), params: cols.map((c) => data[c]) }
}
