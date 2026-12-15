import type { Context, Next } from 'hono'
import type { AppEnv, Env } from '../env'
import { fail } from './errors'

type LimiterName = 'AUTH_LIMITER' | 'DONATION_LIMITER' | 'PUBLIC_LIMITER'

export const clientIp = (c: Context<AppEnv>) => c.req.header('cf-connecting-ip') ?? 'local'

export async function limit(env: Env, name: LimiterName, key: string) {
  const limiter = env[name]
  if (!limiter) return // sin binding (tests/local): no limita
  const { success } = await limiter.limit({ key })
  if (!success) fail(429, 'Demasiados intentos. Esperá un minuto y probá de nuevo.')
}

export const limitByIp = (name: LimiterName) => async (c: Context<AppEnv>, next: Next) => {
  await limit(c.env, name, clientIp(c))
  await next()
}
