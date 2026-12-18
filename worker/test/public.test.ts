import { describe, expect, it, vi } from 'vitest'
import { hmacSha256Hex } from '../src/lib/crypto'
import { runDailyJobs } from '../src/cron'
import { app } from '../src/index'
import { call, createCampaign, createDonation, createOrg, env, jsonResponse, memberToken, mockFetch } from './helpers'

const future = () => new Date(Date.now() + 30 * 86400_000).toISOString()
const past = () => new Date(Date.now() - 86400_000).toISOString()

describe('alcancía pública y resolución de dominios', () => {
  it('resuelve subdominio y dominio propio vigente', async () => {
    const org = await createOrg({ slug: 'jabad' })
    expect((await call('GET', '/public/resolve?host=jabad.charitybox.com')).json.slug).toBe('jabad')
    expect((await call('GET', '/public/resolve?host=nada.charitybox.com')).status).toBe(404)
    expect((await call('GET', '/public/resolve?host=charitybox.com')).status).toBe(404)
    expect((await call('GET', '/public/resolve?host=a.b.charitybox.com')).status).toBe(404)

    await env.DB.prepare("UPDATE organizations SET custom_domain = 'donar.jabad.org', custom_domain_status = 'active', custom_domain_paid_until = ? WHERE id = ?").bind(future(), org.id).run()
    expect((await call('GET', '/public/resolve?host=donar.jabad.org')).json.slug).toBe('jabad')

    await env.DB.prepare('UPDATE organizations SET custom_domain_paid_until = ? WHERE id = ?').bind(past(), org.id).run()
    expect((await call('GET', '/public/resolve?host=donar.jabad.org')).status).toBe(404)
  })

  it('sin subdominios (workers.dev) la alcancía queda en /i/{slug}', async () => {
    const org = await createOrg({ slug: 'kehila' })
    env.SUBDOMAINS = 'false'
    env.BASE_DOMAIN = 'charitybox.demo.workers.dev'
    try {
      expect((await call('GET', '/public/organizations/kehila')).json.organization.public_url).toBe('https://charitybox.demo.workers.dev/i/kehila')
      expect((await call('GET', '/public/resolve?host=kehila.charitybox.demo.workers.dev')).status).toBe(404)
    } finally {
      env.SUBDOMAINS = undefined
      env.BASE_DOMAIN = 'charitybox.com'
    }
    void org
  })

  it('sin BASE_DOMAIN usa el host de workers.dev y rechaza cualquier otro', async () => {
    await createOrg({ slug: 'kehila' })
    env.BASE_DOMAIN = ''
    try {
      expect((await call('GET', '/public/organizations/kehila', { origin: 'https://evil.example' })).status).toBe(503)
      expect(env.BASE_DOMAIN).toBe('')
      const r = await call('GET', '/public/organizations/kehila', { origin: 'https://charitybox.malka.workers.dev' })
      expect(r.json.organization.public_url).toBe('https://charitybox.malka.workers.dev/i/kehila')
    } finally {
      env.BASE_DOMAIN = 'charitybox.com'
      env.SUBDOMAINS = undefined
    }
  })

  it('sin R2, el logo se guarda en D1, se sirve público y al reemplazarlo se borra el anterior', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    const png = (tail: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, tail])
    const upload = (bytes: Uint8Array<ArrayBuffer>) => {
      const fd = new FormData()
      fd.append('logo', new File([bytes], 'l.png', { type: 'image/png' }))
      return call('POST', `/organizations/${org.slug}/logo`, { token, raw: fd })
    }
    const fetchLogo = (url: string) => app.fetch(new Request(`https://charitybox.com${url}`), env, { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext)

    const first = await upload(png(1))
    expect(first.status).toBe(200)
    const res = await fetchLogo(first.json.logo_url)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(png(1))
    expect((await call('GET', `/public/organizations/${org.slug}`)).json.organization.logo_url).toBe(first.json.logo_url)

    const second = await upload(png(2))
    expect((await fetchLogo(first.json.logo_url)).status).toBe(404)
    expect(new Uint8Array(await (await fetchLogo(second.json.logo_url)).arrayBuffer())).toEqual(png(2))

    const uuid = await createDonation(org.id, { status: 'approved' })
    expect((await call('GET', `/public/donations/${uuid}`)).json).toMatchObject({ logo_url: second.json.logo_url, primary_color: '#0f766e' })
  })

  it('una institución suspendida no se muestra', async () => {
    const org = await createOrg({ slug: 'cerrada' })
    await env.DB.prepare('UPDATE organizations SET is_active = 0 WHERE id = ?').bind(org.id).run()
    expect((await call('GET', '/public/organizations/cerrada')).status).toBe(404)
  })

  it('muestra alcancías, recaudado y publicidad, sin datos privados', async () => {
    const org = await createOrg({ mpToken: 'APP_USR-secreto' })
    const c = await createCampaign(org.id, 'Comedor')
    await createDonation(org.id, { campaignId: c, amountCents: 180000, status: 'approved', name: 'Leo', email: 'leo@example.com' })
    const r = await call('GET', `/public/organizations/${org.slug}`)
    expect(r.status).toBe(200)
    expect(r.json.organization.accepts_payments).toBe(true)
    expect(r.json.ads.brand).toBe('Malka Digital')
    expect(r.json.campaigns[0]).toMatchObject({ title: 'Comedor', raised: 1800, donors_count: 1 })
    expect(r.json.recent_donations[0]).toMatchObject({ name: 'Leo', amount: 1800 })
    expect(r.text).not.toContain('leo@example.com')
    expect(r.text).not.toContain('secreto')
  })

  it('donar crea la preferencia de MercadoPago con el token de la institución', async () => {
    const org = await createOrg({ mpToken: 'TEST-123456-abcdef' })
    const c = await createCampaign(org.id)
    const calls = mockFetch((url) => (url.endsWith('/checkout/preferences') ? jsonResponse({ id: 'pref-1', init_point: 'https://mp.test/checkout' }) : undefined))

    const r = await call('POST', `/public/organizations/${org.slug}/donations`, {
      body: { campaign_id: c, amount: 1800, donor_name: 'Leo', donor_email: 'Leo@Example.com' },
    })
    expect(r.status).toBe(201)
    expect(r.json.checkout_url).toBe('https://mp.test/checkout')

    const sent = calls[0]
    expect((sent.init!.headers as Headers).get('Authorization')).toBe('Bearer TEST-123456-abcdef')
    expect(sent.body.items[0].unit_price).toBe(1800)
    expect(sent.body.notification_url).toBe(`https://charitybox.com/api/webhooks/mercadopago/donations/${org.uuid}`)
    expect(sent.body.back_urls.success).toMatch(new RegExp(`^https://${org.slug}\\.charitybox\\.com/gracias\\?donacion=`))

    const d = await env.DB.prepare('SELECT status, amount_cents, donor_email, mp_preference_id FROM donations').first()
    expect(d).toEqual({ status: 'pending', amount_cents: 180000, donor_email: 'leo@example.com', mp_preference_id: 'pref-1' })
  })

  it('si MercadoPago no deja cobrar con esa cuenta, lo explica, registra el motivo y cancela la donación', async () => {
    const org = await createOrg({ mpToken: 'TEST-1' })
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockFetch(() => jsonResponse({ code: 'PA_UNAUTHORIZED_RESULT_FROM_POLICIES', blocked_by: 'PolicyAgent', message: 'At least one policy returned UNAUTHORIZED. leo@example.com', status: 403 }, 403))

    const r = await call('POST', `/public/organizations/${org.slug}/donations`, { body: { amount: 1000, donor_email: 'leo@example.com' } })
    expect(r.status).toBe(422)
    expect(r.json.message).toContain('todavía no puede recibir pagos')
    expect(logged).toHaveBeenCalledWith('MercadoPago preference error', 403, 'PA_UNAUTHORIZED_RESULT_FROM_POLICIES | PolicyAgent | At least one policy returned UNAUTHORIZED. [email]')
    expect(await env.DB.prepare('SELECT status FROM donations').first()).toEqual({ status: 'cancelled' })

    mockFetch(() => new Response('<html>blocked</html>', { status: 500, headers: { 'Content-Type': 'text/html' } }))
    expect((await call('POST', `/public/organizations/${org.slug}/donations`, { body: { amount: 1000 } })).status).toBe(502)
    expect(logged).toHaveBeenLastCalledWith('MercadoPago preference error', 500, 'sin JSON (text/html)')
    logged.mockRestore()
  })

  it('el pago llega a MercadoPago con el nombre que eligió la institución', async () => {
    const org = await createOrg({ mpToken: 'TEST-1' })
    const c = await createCampaign(org.id, 'Alcancía general')
    const calls = mockFetch((url) => (url.endsWith('/checkout/preferences') ? jsonResponse({ id: 'pref-1', init_point: 'https://mp.test/checkout' }) : undefined))
    const donate = (body: object) => call('POST', `/public/organizations/${org.slug}/donations`, { body: { amount: 1000, ...body } })

    await donate({ campaign_id: c })
    await env.DB.prepare("UPDATE organizations SET payment_label = 'Pushke Anoji' WHERE id = ?").bind(org.id).run()
    await donate({ campaign_id: c })
    await donate({})

    const titles = calls.map((x) => x.body.items[0].title)
    expect(titles[0]).toMatch(/^Alcancía general - /)
    expect(titles.slice(1)).toEqual(['Pushke Anoji - Alcancía general', 'Pushke Anoji'])
  })

  it('no se puede donar a una alcancía de otra institución', async () => {
    const org = await createOrg({ mpToken: 'TEST-1' })
    const other = await createOrg()
    const foreign = await createCampaign(other.id)
    const r = await call('POST', `/public/organizations/${org.slug}/donations`, { body: { campaign_id: foreign, amount: 1000 } })
    expect(r.status).toBe(422)
  })

  it('respeta el monto mínimo y exige MercadoPago conectado', async () => {
    const org = await createOrg({ mpToken: 'TEST-1' })
    expect((await call('POST', `/public/organizations/${org.slug}/donations`, { body: { amount: 1 } })).status).toBe(422)
    const sin = await createOrg()
    expect((await call('POST', `/public/organizations/${sin.slug}/donations`, { body: { amount: 1000 } })).status).toBe(422)
  })

  it('ignora una return_url ajena (open redirect)', async () => {
    const org = await createOrg({ slug: 'shul', mpToken: 'TEST-1' })
    const calls = mockFetch(() => jsonResponse({ id: 'p', init_point: 'https://mp.test/c' }))
    await call('POST', '/public/organizations/shul/donations', { body: { amount: 1000, return_url: 'https://evil.com/robar' } })
    expect(calls[0].body.back_urls.success).toMatch(/^https:\/\/shul\.charitybox\.com\/gracias\?donacion=/)
    await call('POST', '/public/organizations/shul/donations', { body: { amount: 1000, return_url: 'https://charitybox.com/i/shul/gracias' } })
    expect(calls[1].body.back_urls.success).toMatch(/^https:\/\/charitybox\.com\/i\/shul\/gracias\?donacion=/)
    void org
  })

  it('si MercadoPago falla, la donación queda cancelada y el error es genérico', async () => {
    const org = await createOrg({ mpToken: 'TEST-1' })
    mockFetch(() => jsonResponse({ error: 'boom' }, 500))
    const r = await call('POST', `/public/organizations/${org.slug}/donations`, { body: { amount: 1000 } })
    expect(r.status).toBe(502)
    expect((await env.DB.prepare('SELECT status FROM donations').first())?.status).toBe('cancelled')
  })
})

describe('webhooks de MercadoPago', () => {
  async function pending(amountCents = 250000) {
    const org = await createOrg({ mpToken: 'TEST-org' })
    const uuid = await createDonation(org.id, { amountCents })
    return { org, uuid }
  }

  it('aprueba la donación consultando la API, no el cuerpo', async () => {
    const { org, uuid } = await pending()
    const calls = mockFetch((url) => (url.endsWith('/v1/payments/999') ? jsonResponse({ id: 999, status: 'approved', external_reference: uuid, transaction_amount: 2500 }) : undefined))
    const r = await call('POST', `/webhooks/mercadopago/donations/${org.uuid}`, { body: { type: 'payment', data: { id: '999' }, status: 'approved' } })
    expect(r.status).toBe(200)
    expect((calls[0].init!.headers as Headers).get('Authorization')).toBe('Bearer TEST-org')
    const d = await env.DB.prepare('SELECT status, mp_payment_id, paid_at FROM donations WHERE uuid = ?').bind(uuid).first()
    expect(d?.status).toBe('approved')
    expect(d?.mp_payment_id).toBe('999')
    expect(d?.paid_at).toBeTruthy()
  })

  it('ignora un pago con monto distinto', async () => {
    const { org, uuid } = await pending()
    mockFetch(() => jsonResponse({ id: 5, status: 'approved', external_reference: uuid, transaction_amount: 1 }))
    await call('POST', `/webhooks/mercadopago/donations/${org.uuid}`, { body: { type: 'payment', data: { id: '5' } } })
    expect((await env.DB.prepare('SELECT status FROM donations').first())?.status).toBe('pending')
  })

  it('no aplica un pago de otra institución', async () => {
    const { uuid } = await pending()
    const attacker = await createOrg({ mpToken: 'TEST-atacante' })
    mockFetch(() => jsonResponse({ id: 6, status: 'approved', external_reference: uuid, transaction_amount: 2500 }))
    await call('POST', `/webhooks/mercadopago/donations/${attacker.uuid}`, { body: { type: 'payment', data: { id: '6' } } })
    expect((await env.DB.prepare('SELECT status FROM donations WHERE uuid = ?').bind(uuid).first())?.status).toBe('pending')
  })

  it('rechaza una firma inválida y acepta una válida', async () => {
    const { org, uuid } = await pending()
    env.MP_WEBHOOK_SECRET = 'secreto'
    try {
      mockFetch(() => jsonResponse({ id: 77, status: 'approved', external_reference: uuid, transaction_amount: 2500 }))
      const bad = await call('POST', `/webhooks/mercadopago/donations/${org.uuid}`, {
        body: { type: 'payment', data: { id: '77' } }, headers: { 'x-signature': 'ts=1,v1=falso', 'x-request-id': 'req-1' },
      })
      expect(bad.status).toBe(401)
      const v1 = await hmacSha256Hex('id:77;request-id:req-1;ts:123;', 'secreto')
      const good = await call('POST', `/webhooks/mercadopago/donations/${org.uuid}`, {
        body: { type: 'payment', data: { id: '77' } }, headers: { 'x-signature': `ts=123,v1=${v1}`, 'x-request-id': 'req-1' },
      })
      expect(good.status).toBe(200)
      expect((await env.DB.prepare('SELECT status FROM donations').first())?.status).toBe('approved')
    } finally {
      env.MP_WEBHOOK_SECRET = undefined
    }
  })

  it('el pago del dominio extiende el período una sola vez aunque llegue dos veces', async () => {
    env.MP_PLATFORM_ACCESS_TOKEN = 'APP_USR-plataforma'
    try {
      const org = await createOrg({ custom: { custom_domain: 'donar.shul.org', custom_domain_status: 'pending_payment' } })
      const ref = crypto.randomUUID()
      const ts = new Date().toISOString()
      await env.DB.prepare("INSERT INTO platform_payments (uuid, organization_id, concept, amount_cents, period_months, created_at, updated_at) VALUES (?, ?, 'custom_domain', 6000000, 12, ?, ?)")
        .bind(ref, org.id, ts, ts).run()
      mockFetch(() => jsonResponse({ id: 10, status: 'approved', external_reference: ref, transaction_amount: 60000 }))

      await call('POST', '/webhooks/mercadopago/platform', { body: { type: 'payment', data: { id: '10' } } })
      const first = await env.DB.prepare('SELECT custom_domain_status, custom_domain_paid_until FROM organizations WHERE id = ?').bind(org.id).first<any>()
      expect(first.custom_domain_status).toBe('pending_dns')
      expect(new Date(first.custom_domain_paid_until).getTime()).toBeGreaterThan(Date.now() + 360 * 86400_000)

      await call('POST', '/webhooks/mercadopago/platform', { body: { type: 'payment', data: { id: '10' } } })
      const second = await env.DB.prepare('SELECT custom_domain_paid_until FROM organizations WHERE id = ?').bind(org.id).first<any>()
      expect(second.custom_domain_paid_until).toBe(first.custom_domain_paid_until)
    } finally {
      env.MP_PLATFORM_ACCESS_TOKEN = undefined
    }
  })
})

describe('dominio propio y tareas diarias', () => {
  it('verifica el CNAME y activa el dominio pago', async () => {
    const org = await createOrg({ custom: { custom_domain: 'donar.shul.org', custom_domain_status: 'pending_dns', custom_domain_paid_until: future() } })
    const { token } = await memberToken(org.id, 'owner')
    mockFetch((url) => (url.startsWith('https://cloudflare-dns.com/') ? jsonResponse({ Answer: [{ type: 5, data: 'domains.charitybox.com.' }] }) : undefined))
    const r = await call('POST', `/organizations/${org.slug}/custom-domain/verify`, { token })
    expect(r.json).toMatchObject({ verified: true, status: 'active', live: true })
    expect((await call('GET', '/public/resolve?host=donar.shul.org')).json.slug).toBe(org.slug)
  })

  it('con Cloudflare for SaaS crea el custom hostname y espera SSL activo', async () => {
    env.CF_API_TOKEN = 'cf-token'
    env.CF_ZONE_ID = 'zona'
    try {
      const org = await createOrg({ custom: { custom_domain: 'donar.shul.org', custom_domain_status: 'pending_dns', custom_domain_paid_until: future() } })
      const { token } = await memberToken(org.id, 'owner')
      const calls = mockFetch((url, init) => {
        if (init?.method === 'POST') return jsonResponse({ success: true, result: { id: 'ch-1' } })
        return jsonResponse({ success: true, result: { id: 'ch-1', status: 'active', ssl: { status: 'active' } } })
      })
      const r = await call('POST', `/organizations/${org.slug}/custom-domain/verify`, { token })
      expect(r.json.live).toBe(true)
      expect(calls[0].url).toBe('https://api.cloudflare.com/client/v4/zones/zona/custom_hostnames')
      expect(calls[0].body).toEqual({ hostname: 'donar.shul.org', ssl: { method: 'http', type: 'dv' } })
    } finally {
      env.CF_API_TOKEN = undefined
      env.CF_ZONE_ID = ''
    }
  })

  it('vence dominios impagos y concilia donaciones pendientes', async () => {
    const expired = await createOrg({ custom: { custom_domain: 'viejo.org', custom_domain_status: 'active', custom_domain_paid_until: past() } })
    const org = await createOrg({ mpToken: 'TEST-org' })
    const uuid = await createDonation(org.id, { amountCents: 100000 })
    mockFetch((url) => (url.includes('/v1/payments/search') ? jsonResponse({ results: [{ id: 42, status: 'approved', external_reference: uuid, transaction_amount: 1000 }] }) : undefined))

    await runDailyJobs(env)
    expect((await env.DB.prepare('SELECT custom_domain_status FROM organizations WHERE id = ?').bind(expired.id).first())?.custom_domain_status).toBe('expired')
    expect((await env.DB.prepare('SELECT status FROM donations WHERE uuid = ?').bind(uuid).first())?.status).toBe('approved')
  })
})
