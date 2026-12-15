import { describe, expect, it } from 'vitest'
import { auditCount, call, createOrg, createUser, addMember, env, login } from './helpers'

const register = (over: Record<string, unknown> = {}) =>
  call('POST', '/auth/register', {
    body: {
      name: 'Ana', email: 'ana@example.com', password: 'Segura-Clave-2026', password_confirmation: 'Segura-Clave-2026',
      organization_name: 'Jabad Belgrano', ...over,
    },
  })

describe('registro y login', () => {
  it('crea la institución con subdominio automático, dueño y alcancía general', async () => {
    const r = await register()
    expect(r.status).toBe(201)
    expect(r.json.organization).toEqual({ slug: 'jabad-belgrano', public_url: 'https://jabad-belgrano.charitybox.com' })
    expect(r.json.token).toMatch(/^cb_/)

    const role = await env.DB.prepare(
      `SELECT ou.role FROM organization_user ou JOIN users u ON u.id = ou.user_id WHERE u.email = 'ana@example.com'`,
    ).first<{ role: string }>()
    expect(role?.role).toBe('owner')
    const campaigns = await env.DB.prepare(`SELECT COUNT(*) AS n FROM campaigns`).first<{ n: number }>()
    expect(campaigns?.n).toBe(1)
  })

  it('numera el subdominio si ya existe', async () => {
    await createOrg({ slug: 'jabad-belgrano' })
    const r = await register()
    expect(r.json.organization.slug).toBe('jabad-belgrano-2')
  })

  it('rechaza subdominio reservado, clave débil y email repetido con 422', async () => {
    let r = await register({ slug: 'admin', password: 'corta', password_confirmation: 'corta' })
    expect(r.status).toBe(422)
    expect(Object.keys(r.json.errors)).toContain('password')

    r = await register({ slug: 'admin' })
    expect(r.status).toBe(422)
    expect(r.json.errors.slug).toBeDefined()

    await createUser({ email: 'ana@example.com' })
    r = await register()
    expect(r.status).toBe(422)
    expect(r.json.errors.email).toBeDefined()
  })

  it('login inválido devuelve un mensaje genérico y queda auditado', async () => {
    await createUser({ email: 'a@example.com' })
    const before = await auditCount('auth.login_failed')
    const r = await call('POST', '/auth/login', { body: { email: 'a@example.com', password: 'mala' } })
    expect(r.status).toBe(422)
    expect(r.json.errors.email[0]).toBe('Credenciales inválidas.')
    const r2 = await call('POST', '/auth/login', { body: { email: 'noexiste@example.com', password: 'mala' } })
    expect(r2.json.errors.email[0]).toBe('Credenciales inválidas.')
    expect(await auditCount('auth.login_failed')).toBe(before + 2)
  })

  it('login devuelve token; /me lista permisos sin datos sensibles; logout lo invalida', async () => {
    const u = await createUser({ email: 'a@example.com' })
    const org = await createOrg()
    await addMember(org.id, u.id, 'viewer')
    const token = await login('a@example.com')

    const me = await call('GET', '/me', { token })
    expect(me.status).toBe(200)
    expect(me.json.organizations[0].role).toBe('viewer')
    expect(me.json.organizations[0].can).toEqual(['dashboard.ver', 'alcancias.ver', 'donaciones.ver'])
    expect(me.text).not.toContain('password')

    expect((await call('POST', '/auth/logout', { token })).status).toBe(200)
    expect((await call('GET', '/me', { token })).status).toBe(401)
  })

  it('el token se guarda hasheado y vence', async () => {
    const u = await createUser({ email: 'a@example.com' })
    const token = await login('a@example.com')
    const stored = await env.DB.prepare('SELECT token_hash FROM api_tokens WHERE user_id = ?').bind(u.id).first<{ token_hash: string }>()
    expect(stored?.token_hash).not.toContain(token)
    await env.DB.prepare("UPDATE api_tokens SET expires_at = '2000-01-01T00:00:00.000Z'").run()
    expect((await call('GET', '/me', { token })).status).toBe(401)
  })

  it('un invitado no accede al panel ni al admin', async () => {
    const org = await createOrg()
    expect((await call('GET', `/organizations/${org.slug}/dashboard`)).status).toBe(401)
    expect((await call('GET', '/me')).status).toBe(401)
    expect((await call('GET', '/admin/organizations', { token: 'cb_falso' })).status).toBe(401)
  })
})
