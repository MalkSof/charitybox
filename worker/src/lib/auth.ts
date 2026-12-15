import type { Context, Next } from 'hono'
import type { AppEnv, Env, User } from '../env'
import { ROLES } from '../env'
import { b64url, randomBytes, sha256Hex } from './crypto'
import { one, run } from './db'
import { fail } from './errors'
import { now } from './util'

const TOKEN_DAYS = 30

export async function issueToken(env: Env, userId: number, name: string): Promise<string> {
  const token = 'cb_' + b64url(randomBytes(32))
  const expires = new Date(Date.now() + TOKEN_DAYS * 86400_000).toISOString()
  await run(
    env,
    'INSERT INTO api_tokens (user_id, token_hash, name, abilities, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    userId, await sha256Hex(token), name.slice(0, 80), 'panel', expires, now(),
  )
  return token
}

/** Middleware: exige un token Bearer válido, vigente y con la habilidad "panel". */
export async function requireAuth(c: Context<AppEnv>, next: Next) {
  const header = c.req.header('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token.startsWith('cb_')) fail(401, 'No autenticado.')

  const row = await one<User & { token_id: number; abilities: string; expires_at: string }>(
    c.env,
    `SELECT u.id, u.name, u.email, u.is_superadmin, t.id AS token_id, t.abilities, t.expires_at
       FROM api_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?`,
    await sha256Hex(token),
  )
  if (!row || row.expires_at < now() || !row.abilities.split(',').includes('panel')) fail(401, 'No autenticado.')

  c.set('user', { id: row!.id, name: row!.name, email: row!.email, is_superadmin: row!.is_superadmin })
  c.set('tokenId', row!.token_id)
  await next()
}

export function permissionsFor(role: string | null | undefined): string[] {
  return role ? (ROLES[role] ?? []) : []
}

export interface OrgAccess {
  org: Record<string, any>
  role: string
  can: string[]
}

/**
 * Carga la institución por slug y verifica que el usuario tenga el permiso.
 * Deny by default: sin membresía o sin permiso -> 403.
 */
export async function orgFor(c: Context<AppEnv>, slug: string, permission: string): Promise<OrgAccess> {
  const user = c.get('user')
  const row = await one(
    c.env,
    `SELECT o.*, ou.role AS member_role FROM organizations o
       LEFT JOIN organization_user ou ON ou.organization_id = o.id AND ou.user_id = ?
      WHERE o.slug = ? AND o.deleted_at IS NULL`,
    user.id, slug,
  )
  if (!row) fail(404, 'Institución no encontrada.')
  const can = permissionsFor(row!.member_role)
  if (!can.includes(permission)) fail(403, 'No tenés permiso para esta acción.')
  return { org: row!, role: row!.member_role, can }
}

export function requireSuperadmin(c: Context<AppEnv>) {
  if (!c.get('user').is_superadmin) fail(403, 'No tenés permiso para esta acción.')
}
