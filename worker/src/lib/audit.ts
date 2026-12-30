import type { Context } from 'hono'
import type { AppEnv, Env } from '../env'
import { now } from './util'

const REDACT = ['password', 'password_hash', 'token', 'access_token', 'refresh_token', 'mp_access_token_enc', 'mp_refresh_token_enc', 'secret_key', 'stripe_key_enc', 'stripe_webhook_secret_enc']

function clean(data?: Record<string, unknown> | null): string | null {
  if (!data) return null
  const copy = { ...data }
  for (const k of REDACT) if (k in copy) copy[k] = '[redactado]'
  return JSON.stringify(copy)
}

interface AuditInput {
  action: string
  userId?: number | null
  organizationId?: number | null
  subjectType?: string
  subjectId?: number | null
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
}

/** Registro de auditoría (append-only: la base rechaza UPDATE/DELETE). */
export function auditStmt(env: Env, input: AuditInput, req?: Request) {
  return env.DB.prepare(
    `INSERT INTO audit_logs (user_id, organization_id, action, subject_type, subject_id, before_json, after_json, ip, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    input.userId ?? null,
    input.organizationId ?? null,
    input.action,
    input.subjectType ?? null,
    input.subjectId ?? null,
    clean(input.before),
    clean(input.after),
    req?.headers.get('cf-connecting-ip') ?? null,
    req?.headers.get('user-agent')?.slice(0, 255) ?? null,
    now(),
  )
}

export async function audit(c: Context<AppEnv>, input: AuditInput) {
  await auditStmt(c.env, { userId: c.get('user')?.id, ...input }, c.req.raw).run()
}
