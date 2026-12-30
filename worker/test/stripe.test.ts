import { beforeEach, describe, expect, it, vi } from 'vitest'
import { runDailyJobs } from '../src/cron'
import { hmacSha256Hex } from '../src/lib/crypto'
import { auditCount, call, createCampaign, createDonation, createOrg, env, jsonResponse, memberToken, mockFetch } from './helpers'

const KEY = 'rk_live_abc123'
const SECRET = 'whsec_de_prueba'
const row = (sql: string, ...p: unknown[]) => env.DB.prepare(sql).bind(...p).first<any>()
const params = (c: { init?: RequestInit }) => Object.fromEntries(new URLSearchParams(c.init!.body as string))

function mockStripe(over: (url: string, init?: RequestInit) => Response | undefined = () => undefined) {
  let n = 0
  return mockFetch((url, init) => {
    const custom = over(url, init)
    if (custom) return custom
    if (url.endsWith('/v1/checkout/sessions')) return jsonResponse({ id: `cs_live_${++n}`, url: `https://checkout.stripe.com/c/${n}` })
    if (url.endsWith('/expire')) return jsonResponse({ status: 'expired' })
    if (url.endsWith('/v1/webhook_endpoints')) return jsonResponse({ id: 'we_1', secret: SECRET })
    if (url.includes('/v1/webhook_endpoints/')) return jsonResponse({ deleted: true })
    return undefined
  })
}

async function connected(opts: { country?: string; currency?: string; key?: string; mpToken?: string } = {}) {
  const org = await createOrg({ mpToken: opts.mpToken })
  await env.DB.prepare('UPDATE organizations SET country = ?, currency = ? WHERE id = ?').bind(opts.country ?? 'US', opts.country === 'AR' ? 'ARS' : (opts.currency ?? 'USD'), org.id).run()
  const { token } = await memberToken(org.id, 'owner')
  mockStripe()
  const r = await call('POST', `/organizations/${org.slug}/stripe`, { token, body: { secret_key: opts.key ?? KEY, currency: opts.currency ?? 'USD' } })
  expect(r.status).toBe(200)
  return { org, token }
}

async function sendEvent(orgUuid: string, type: string, object: object, opts: { secret?: string; age?: number } = {}) {
  const raw = JSON.stringify({ id: 'evt_1', type, data: { object } })
  const t = Math.floor(Date.now() / 1000) - (opts.age ?? 0)
  const v1 = await hmacSha256Hex(`${t}.${raw}`, opts.secret ?? SECRET)
  return call('POST', `/webhooks/stripe/${orgUuid}`, { raw, headers: { 'Stripe-Signature': `t=${t},v1=${v1}`, 'Content-Type': 'application/json' } })
}

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))

describe('conectar Stripe', () => {
  it('prueba la clave, registra el aviso y la guarda cifrada', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    const calls = mockStripe()
    expect((await call('POST', `/organizations/${org.slug}/stripe`, { token, body: { secret_key: KEY, currency: 'USD' } })).status).toBe(200)

    expect(calls.map((c) => c.url.replace('https://api.stripe.com/v1/', ''))).toEqual(['checkout/sessions', 'checkout/sessions/cs_live_1/expire', 'webhook_endpoints'])
    expect(params(calls[2]).url).toBe(`https://charitybox.com/api/webhooks/stripe/${org.uuid}`)
    const o = await row('SELECT * FROM organizations WHERE id = ?', org.id)
    expect(o.stripe_key_enc).toMatch(/^v1:/)
    expect(o.stripe_webhook_secret_enc).toMatch(/^v1:/)
    expect(o.currency).toBe('ARS') // en Argentina la moneda principal sigue siendo el peso

    const st = await call('GET', `/organizations/${org.slug}/stripe`, { token })
    expect(st.json).toMatchObject({ connected: true, livemode: true, currency: 'USD', country_supported: false })
    expect(st.text).not.toContain(KEY)
    expect((await call('GET', `/organizations/${org.slug}/dashboard`, { token })).text).not.toMatch(/stripe_key|whsec/)
  })

  it('rechaza claves de acceso total, inválidas o sin permisos, y no guarda nada', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    const connect = (secret_key: string, currency = 'USD') => call('POST', `/organizations/${org.slug}/stripe`, { token, body: { secret_key, currency } })
    expect((await connect('sk_live_abc')).json.message).toContain('acceso total')
    expect((await connect('cualquiera')).status).toBe(422)
    expect((await connect(KEY, 'ARS')).status).toBe(422)
    mockStripe((url) => (url.endsWith('/checkout/sessions') ? jsonResponse({ error: { type: 'invalid_request_error' } }, 401) : undefined))
    expect((await connect(KEY)).json.message).toContain('no aceptó')
    mockStripe((url) => (url.endsWith('/webhook_endpoints') ? jsonResponse({ error: { type: 'invalid_request_error' } }, 403) : undefined))
    expect((await connect(KEY)).json.message).toContain('Webhook Endpoints')
    expect((await row('SELECT stripe_key_enc FROM organizations WHERE id = ?', org.id)).stripe_key_enc).toBeNull()
  })

  it('solo el dueño la ve y la cambia', async () => {
    const { org } = await connected()
    const { token } = await memberToken(org.id, 'admin')
    const other = await memberToken((await createOrg()).id, 'owner')
    for (const t of [token, other.token]) {
      expect((await call('GET', `/organizations/${org.slug}/stripe`, { token: t })).status).toBe(403)
      expect((await call('POST', `/organizations/${org.slug}/stripe`, { token: t, body: { secret_key: KEY, currency: 'USD' } })).status).toBe(403)
      expect((await call('DELETE', `/organizations/${org.slug}/stripe`, { token: t })).status).toBe(403)
    }
  })

  it('al desconectar borra el aviso y las credenciales, y anula las donaciones de prueba', async () => {
    const { org, token } = await connected({ key: 'rk_test_abc' })
    const real = await createDonation(org.id, { status: 'approved' })
    const test = await createDonation(org.id, { status: 'approved' })
    await env.DB.prepare("UPDATE donations SET stripe_session_id = 'cs_test_1' WHERE uuid = ?").bind(test).run()
    const calls = mockStripe()
    expect((await call('DELETE', `/organizations/${org.slug}/stripe`, { token })).status).toBe(200)
    expect(calls[0]).toMatchObject({ url: 'https://api.stripe.com/v1/webhook_endpoints/we_1', init: { method: 'DELETE' } })
    expect(await row('SELECT stripe_key_enc, stripe_webhook_secret_enc FROM organizations WHERE id = ?', org.id)).toEqual({ stripe_key_enc: null, stripe_webhook_secret_enc: null })
    expect((await row('SELECT status FROM donations WHERE uuid = ?', test)).status).toBe('cancelled')
    expect((await row('SELECT status FROM donations WHERE uuid = ?', real)).status).toBe('approved')
  })
})

describe('país de la institución', () => {
  const register = (country?: string) =>
    call('POST', '/auth/register', {
      body: { name: 'Ana', email: 'ana@example.com', password: 'Segura-Clave-2026', password_confirmation: 'Segura-Clave-2026', organization_name: 'Beit Miami', country },
    })

  it('la de afuera nace en su moneda y no puede usar MercadoPago', async () => {
    const r = await register('US')
    const slug = r.json.organization.slug
    const org = await row('SELECT * FROM organizations WHERE slug = ?', slug)
    expect(org).toMatchObject({ country: 'US', currency: 'USD' })
    expect((await call('GET', `/public/organizations/${slug}`)).json.campaigns[0].suggested_amounts).toEqual([10, 25, 50, 100])
    const token = r.json.token
    const mp = await call('POST', `/organizations/${slug}/mercadopago/token`, { token, body: { access_token: 'APP_USR-1' } })
    expect(mp.status).toBe(422)
    expect(mp.json.message).toContain('solo para instituciones de Argentina')
    expect((await call('GET', `/organizations/${slug}/mercadopago`, { token })).json.allowed).toBe(false)

    // Aunque quedara una credencial vieja guardada, no se ofrece.
    await env.DB.prepare("UPDATE organizations SET mp_access_token_enc = 'v1:x:y' WHERE id = ?").bind(org.id).run()
    expect((await call('GET', `/public/organizations/${slug}`)).json.organization.payment_methods).toEqual([])
  })

  it('sin país es de Argentina, y rechaza un país que no existe', async () => {
    expect((await register('XX')).status).toBe(422)
    const r = await register()
    expect(await row('SELECT country, currency FROM organizations WHERE slug = ?', r.json.organization.slug)).toEqual({ country: 'AR', currency: 'ARS' })
  })

  it('se puede corregir solo sin MercadoPago conectado y sin donaciones', async () => {
    const org = await createOrg({ mpToken: 'TEST-1' })
    const { token } = await memberToken(org.id, 'owner')
    const change = (country: string) => call('PUT', `/organizations/${org.slug}`, { token, body: { country } })
    expect((await change('US')).json.errors.country[0]).toContain('desconectá MercadoPago')
    await env.DB.prepare('UPDATE organizations SET mp_access_token_enc = NULL WHERE id = ?').bind(org.id).run()
    const c = await createCampaign(org.id)
    await env.DB.prepare("UPDATE campaigns SET suggested_amounts = '[1000,2500,5000,10000]' WHERE id = ?").bind(c).run()
    expect((await change('US')).status).toBe(200)
    expect(await row('SELECT country, currency FROM organizations WHERE id = ?', org.id)).toEqual({ country: 'US', currency: 'USD' })
    expect((await row('SELECT suggested_amounts FROM campaigns WHERE id = ?', c)).suggested_amounts).toBeNull()
    await createDonation(org.id, { status: 'approved' })
    expect((await change('AR')).status).toBe(422)
  })
})

describe('donar con Stripe', () => {
  it('crea el checkout con la clave de la institución', async () => {
    const { org } = await connected()
    const c = await createCampaign(org.id, 'Becas')
    const calls = mockStripe()
    const r = await call('POST', `/public/organizations/${org.slug}/donations`, { body: { campaign_id: c, amount: 18.5, donor_email: 'leo@example.com' } })
    expect(r.status).toBe(201)
    expect(r.json.checkout_url).toBe('https://checkout.stripe.com/c/1')
    expect((calls[0].init!.headers as any).Authorization).toBe(`Bearer ${KEY}`)
    const p = params(calls[0])
    expect(p).toMatchObject({
      mode: 'payment', client_reference_id: r.json.donation, customer_email: 'leo@example.com', cancel_url: `https://${org.slug}.charitybox.com`,
      'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': '1850',
    })
    expect(p.success_url).toBe(`https://${org.slug}.charitybox.com/gracias?donacion=${r.json.donation}`)
    expect(await row('SELECT provider, currency, amount_cents, status, stripe_session_id FROM donations')).toEqual({ provider: 'stripe', currency: 'USD', amount_cents: 1850, status: 'pending', stripe_session_id: 'cs_live_1' })
    expect((await call('GET', `/public/donations/${r.json.donation}`)).json).toMatchObject({ currency: 'USD', provider: 'stripe' })
  })

  it('con los dos medios el donante elige; cada uno con su moneda y su mínimo', async () => {
    const { org } = await connected({ country: 'AR', mpToken: 'TEST-1' })
    const pub = (await call('GET', `/public/organizations/${org.slug}`)).json.organization
    expect(pub.payment_methods.map((m: any) => [m.provider, m.currency])).toEqual([['mercadopago', 'ARS'], ['stripe', 'USD']])
    const calls = mockStripe((url) => (url.includes('/checkout/preferences') ? jsonResponse({ id: 'p', init_point: 'https://mp.test/c' }) : undefined))
    const donate = (body: object) => call('POST', `/public/organizations/${org.slug}/donations`, { body })
    expect((await donate({ amount: 1000 })).json.checkout_url).toBe('https://mp.test/c')
    expect((await donate({ amount: 10 })).json.errors.amount[0]).toBe('El monto mínimo es $100.')
    expect((await donate({ amount: 10, provider: 'stripe' })).json.checkout_url).toContain('stripe.com')
    expect((await donate({ amount: 0.5, provider: 'stripe' })).json.errors.amount[0]).toBe('El monto mínimo es 1 USD.')
    expect(calls).toHaveLength(2)
    const mpOnly = await createOrg({ mpToken: 'TEST-1' })
    expect((await call('POST', `/public/organizations/${mpOnly.slug}/donations`, { body: { amount: 1000, provider: 'stripe' } })).status).toBe(422)
  })

  it('si Stripe falla, la donación queda cancelada y el error es genérico', async () => {
    const { org } = await connected()
    mockStripe((url) => (url.endsWith('/checkout/sessions') ? jsonResponse({ error: { message: 'detalle interno' } }, 500) : undefined))
    const r = await call('POST', `/public/organizations/${org.slug}/donations`, { body: { amount: 10 } })
    expect(r.status).toBe(502)
    expect(r.text).not.toContain('detalle interno')
    expect((await row('SELECT status FROM donations')).status).toBe('cancelled')
  })
})

describe('avisos de Stripe', () => {
  async function pending() {
    const { org, token } = await connected()
    mockStripe()
    const id = (await call('POST', `/public/organizations/${org.slug}/donations`, { body: { amount: 25 } })).json.donation
    const session = { id: 'cs_live_1', status: 'complete', payment_status: 'paid', amount_total: 2500, currency: 'usd', payment_intent: 'pi_1' }
    const status = async () => (await row('SELECT status FROM donations WHERE uuid = ?', id)).status
    return { org, token, session, status }
  }

  it('aprueba la donación una sola vez y sigue devoluciones y contracargos', async () => {
    const { org, session, status } = await pending()
    const before = await auditCount('donation.status_changed')
    expect((await sendEvent(org.uuid, 'checkout.session.completed', session)).status).toBe(200)
    expect(await status()).toBe('approved')
    await sendEvent(org.uuid, 'checkout.session.completed', session)
    expect(await auditCount('donation.status_changed')).toBe(before + 1)

    await sendEvent(org.uuid, 'charge.refunded', { payment_intent: 'pi_1', refunded: false }) // parcial
    expect(await status()).toBe('approved')
    await sendEvent(org.uuid, 'charge.dispute.funds_withdrawn', { payment_intent: 'pi_1' })
    expect(await status()).toBe('charged_back')
    await sendEvent(org.uuid, 'charge.dispute.funds_reinstated', { payment_intent: 'pi_1' })
    expect(await status()).toBe('approved')
    await sendEvent(org.uuid, 'charge.refunded', { payment_intent: 'pi_1', refunded: true })
    expect(await status()).toBe('refunded')
    await sendEvent(org.uuid, 'checkout.session.completed', session) // repetido y tarde
    expect(await status()).toBe('refunded')
  })

  it('rechaza firmas falsas, viejas o ausentes', async () => {
    const { org, session, status } = await pending()
    expect((await sendEvent(org.uuid, 'checkout.session.completed', session, { secret: 'otro' })).status).toBe(400)
    expect((await sendEvent(org.uuid, 'checkout.session.completed', session, { age: 600 })).status).toBe(400)
    expect((await call('POST', `/webhooks/stripe/${org.uuid}`, { body: { type: 'checkout.session.completed', data: { object: session } } })).status).toBe(400)
    expect(await status()).toBe('pending')
  })

  it('no aprueba un monto o una moneda distintos, ni la donación de otra institución', async () => {
    const { org, session, status } = await pending()
    await sendEvent(org.uuid, 'checkout.session.completed', { ...session, amount_total: 1 })
    await sendEvent(org.uuid, 'checkout.session.completed', { ...session, currency: 'mxn' })
    const other = await connected()
    await sendEvent(other.org.uuid, 'checkout.session.completed', session)
    expect(await status()).toBe('pending')
  })

  it('débito bancario: queda en proceso hasta que se confirma o falla, aunque los avisos lleguen al revés', async () => {
    const { org, session, status } = await pending()
    await sendEvent(org.uuid, 'checkout.session.completed', { ...session, payment_status: 'unpaid' })
    expect(await status()).toBe('in_process')
    await sendEvent(org.uuid, 'checkout.session.async_payment_failed', { ...session, payment_status: 'unpaid' })
    expect(await status()).toBe('rejected')
    await sendEvent(org.uuid, 'checkout.session.completed', { ...session, payment_status: 'unpaid' })
    expect(await status()).toBe('rejected')
  })

  it('un checkout abandonado se cancela, y la conciliación diaria recupera un aviso perdido', async () => {
    const { org, session, status } = await pending()
    mockFetch((url) => (url.endsWith('/v1/checkout/sessions/cs_live_1') ? jsonResponse(session) : undefined))
    await runDailyJobs(env)
    expect(await status()).toBe('approved')
    void org
    const second = await pending()
    await sendEvent(second.org.uuid, 'checkout.session.expired', { ...second.session, status: 'expired', payment_status: 'unpaid', payment_intent: null })
    expect(await second.status()).toBe('cancelled')
  })
})

it('pesos y dólares nunca se suman', async () => {
  const { org, token } = await connected({ country: 'AR', mpToken: 'TEST-1' })
  const c = await createCampaign(org.id)
  await createDonation(org.id, { campaignId: c, amountCents: 100000, status: 'approved' })
  const usd = await createDonation(org.id, { campaignId: c, amountCents: 5000, status: 'approved' })
  await env.DB.prepare("UPDATE donations SET currency = 'USD', provider = 'stripe' WHERE uuid = ?").bind(usd).run()

  const d = (await call('GET', `/organizations/${org.slug}/dashboard`, { token })).json
  expect(d.stats).toMatchObject({ total: 1000, this_month: 1000, count: 2, other: [{ currency: 'USD', total: 50, this_month: 50 }] })
  expect(d.monthly.at(-1).total).toBe(1000)
  expect(d.monthly_other[0].months.at(-1).total).toBe(50)
  const expected = { raised: 1000, raised_other: [{ currency: 'USD', amount: 50 }], donors_count: 2 }
  expect((await call('GET', `/organizations/${org.slug}/campaigns`, { token })).json.data[0]).toMatchObject(expected)
  expect((await call('GET', `/public/organizations/${org.slug}`)).json.campaigns[0]).toMatchObject(expected)
  expect((await call('GET', `/organizations/${org.slug}/donations/export`, { token })).text).toContain('Stripe')
})
