import { describe, expect, it } from 'vitest'
import { auditCount, call, createCampaign, createDonation, createOrg, createUser, env, jsonResponse, login, memberToken, mockFetch } from './helpers'

describe('panel: permisos e IDOR', () => {
  it('el dueño ve el dashboard sin credenciales de MercadoPago', async () => {
    const org = await createOrg({ mpToken: 'APP_USR-secreto' })
    await createDonation(org.id, { amountCents: 500000, status: 'approved', email: 'x@example.com' })
    const { token } = await memberToken(org.id, 'owner')
    const r = await call('GET', `/organizations/${org.slug}/dashboard`, { token })
    expect(r.status).toBe(200)
    expect(r.json.stats.total).toBe(5000)
    expect(r.json.monthly).toHaveLength(12)
    expect(r.json.organization.mercadopago_connected).toBe(true)
    expect(r.text).not.toContain('secreto')
    expect(r.text).not.toContain('mp_access_token')
  })

  it('un usuario de otra institución recibe 403', async () => {
    const mine = await createOrg()
    const other = await createOrg()
    const { token } = await memberToken(mine.id, 'owner')
    expect((await call('GET', `/organizations/${other.slug}/dashboard`, { token })).status).toBe(403)
    expect((await call('GET', `/organizations/${other.slug}/donations`, { token })).status).toBe(403)
    expect((await call('PUT', `/organizations/${other.slug}`, { token, body: { name: 'Hackeada' } })).status).toBe(403)
  })

  it('el nombre de los pagos se guarda, se puede borrar y no se pisa al editar otra cosa', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'admin')
    const save = (body: object) => call('PUT', `/organizations/${org.slug}`, { token, body })
    const label = async () => (await call('GET', `/organizations/${org.slug}/dashboard`, { token })).json.organization.payment_label

    expect((await save({ payment_label: ' Pushke Anoji ' })).status).toBe(200)
    expect(await label()).toBe('Pushke Anoji')
    await save({ description: 'Otra cosa' })
    expect(await label()).toBe('Pushke Anoji')
    expect((await save({ payment_label: 'x'.repeat(61) })).status).toBe(422)
    await save({ payment_label: '' })
    expect(await label()).toBeNull()
  })

  it('no se puede editar ni borrar una alcancía de otra institución (IDOR)', async () => {
    const mine = await createOrg()
    const other = await createOrg()
    const foreign = await createCampaign(other.id, 'Ajena')
    const { token } = await memberToken(mine.id, 'owner')
    expect((await call('PUT', `/organizations/${mine.slug}/campaigns/${foreign}`, { token, body: { title: 'Mía' } })).status).toBe(404)
    expect((await call('DELETE', `/organizations/${mine.slug}/campaigns/${foreign}`, { token })).status).toBe(404)
    const row = await env.DB.prepare('SELECT title, deleted_at FROM campaigns WHERE id = ?').bind(foreign).first()
    expect(row).toEqual({ title: 'Ajena', deleted_at: null })
  })

  it('"solo consulta" no crea alcancías, no exporta ni toca MercadoPago', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'viewer')
    expect((await call('POST', `/organizations/${org.slug}/campaigns`, { token, body: { title: 'Nueva' } })).status).toBe(403)
    expect((await call('GET', `/organizations/${org.slug}/donations/export`, { token })).status).toBe(403)
    expect((await call('GET', `/organizations/${org.slug}/mercadopago`, { token })).status).toBe(403)
    expect((await call('GET', `/organizations/${org.slug}/donations`, { token })).status).toBe(200)
  })

  it('el administrador crea alcancías y queda auditado', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'admin')
    const before = await auditCount('campaign.created')
    const r = await call('POST', `/organizations/${org.slug}/campaigns`, { token, body: { title: 'Kimjá de Pesaj', goal_amount: 100000, suggested_amounts: [1000, 5000] } })
    expect(r.status).toBe(201)
    expect(r.json.data).toMatchObject({ slug: 'kimja-de-pesaj', goal_amount: 100000, suggested_amounts: [1000, 5000], raised: 0 })
    expect(await auditCount('campaign.created')).toBe(before + 1)

    const upd = await call('PUT', `/organizations/${org.slug}/campaigns/${r.json.data.id}`, { token, body: { is_active: false, goal_amount: null } })
    expect(upd.json.data).toMatchObject({ is_active: false, goal_amount: null, title: 'Kimjá de Pesaj' })
  })

  it('validación de alcancía devuelve 422 por campo', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    const r = await call('POST', `/organizations/${org.slug}/campaigns`, { token, body: { title: '', goal_amount: -5 } })
    expect(r.status).toBe(422)
    expect(Object.keys(r.json.errors)).toEqual(expect.arrayContaining(['title', 'goal_amount']))
  })

  it('el listado enmascara emails y el CSV neutraliza fórmulas y queda auditado', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    await createDonation(org.id, { status: 'approved', name: '=HYPERLINK("x")', email: 'juanperez@example.com' })

    const list = await call('GET', `/organizations/${org.slug}/donations?status=approved`, { token })
    expect(list.json.data[0].donor_email).toBe('ju•••••••@example.com')
    expect(list.json.meta.total).toBe(1)

    const before = await auditCount('donations.exported')
    const csv = await call('GET', `/organizations/${org.slug}/donations/export`, { token })
    expect(csv.status).toBe(200)
    expect(csv.headers.get('content-type')).toContain('text/csv')
    expect(csv.text).toContain(`"'=HYPERLINK(""x"")"`)
    expect(await auditCount('donations.exported')).toBe(before + 1)
  })

  it('los filtros inválidos devuelven 422 (orden por whitelist)', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    expect((await call('GET', `/organizations/${org.slug}/donations?sort=password`, { token })).status).toBe(422)
  })

  it('no se puede quitar al dueño; se suma un miembro existente', async () => {
    const org = await createOrg()
    const { token, user } = await memberToken(org.id, 'owner')
    expect((await call('DELETE', `/organizations/${org.slug}/members/${user.id}`, { token })).status).toBe(422)
    const other = await createUser({ email: 'equipo@example.com' })
    expect((await call('POST', `/organizations/${org.slug}/members`, { token, body: { email: 'equipo@example.com', role: 'owner' } })).status).toBe(422)
    expect((await call('POST', `/organizations/${org.slug}/members`, { token, body: { email: 'equipo@example.com', role: 'admin' } })).status).toBe(201)
    expect((await call('DELETE', `/organizations/${org.slug}/members/${other.id}`, { token })).status).toBe(200)
  })

  it('guarda el Access Token de MercadoPago cifrado después de verificarlo', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    mockFetch((url) => (url.endsWith('/users/me') ? jsonResponse({ id: 123456789 }) : undefined))
    const r = await call('POST', `/organizations/${org.slug}/mercadopago/token`, { token, body: { access_token: 'APP_USR-1234-abcd' } })
    expect(r.status).toBe(200)
    const row = await env.DB.prepare('SELECT mp_access_token_enc FROM organizations WHERE id = ?').bind(org.id).first<{ mp_access_token_enc: string }>()
    expect(row?.mp_access_token_enc).toMatch(/^v1:/)
    expect(row?.mp_access_token_enc).not.toContain('APP_USR')
    const show = await call('GET', `/organizations/${org.slug}/mercadopago`, { token })
    expect(show.json).toMatchObject({ connected: true, method: 'manual', account_id: '••••6789' })
  })

  it('rechaza un Access Token que MercadoPago no acepta', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    mockFetch(() => jsonResponse({ message: 'invalid' }, 401))
    const r = await call('POST', `/organizations/${org.slug}/mercadopago/token`, { token, body: { access_token: 'APP_USR-1234-abcd' } })
    expect(r.status).toBe(422)
  })

  it('el dominio propio no puede ser de la plataforma y se normaliza', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    expect((await call('PUT', `/organizations/${org.slug}/custom-domain`, { token, body: { domain: 'otra.charitybox.com' } })).status).toBe(422)
    const r = await call('PUT', `/organizations/${org.slug}/custom-domain`, { token, body: { domain: 'https://Donar.MiShul.org/' } })
    expect(r.status).toBe(200)
    expect(r.json).toMatchObject({ domain: 'donar.mishul.org', status: 'pending_payment', live: false })
  })

  it('solo un superadmin ve el admin de la plataforma', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    expect((await call('GET', '/admin/organizations', { token })).status).toBe(403)
    // ...y el middleware de admin no bloquea el panel de un usuario normal
    expect((await call('GET', `/organizations/${org.slug}/dashboard`, { token })).status).toBe(200)

    const admin = await createUser({ email: 'root@example.com', superadmin: true })
    const adminToken = await login(admin.email)
    const r = await call('GET', '/admin/organizations', { token: adminToken })
    expect(r.status).toBe(200)
    expect(r.json.stats.organizations).toBe(1)
    expect((await call('POST', `/admin/organizations/${org.slug}/toggle`, { token: adminToken })).json.is_active).toBe(false)
  })

  it('el log de auditoría es append-only', async () => {
    await expect(env.DB.prepare('DELETE FROM audit_logs').run()).rejects.toThrow()
    await expect(env.DB.prepare("UPDATE audit_logs SET action = 'x'").run()).rejects.toThrow()
  })
})
