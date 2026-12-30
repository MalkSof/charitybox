import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { translate, visitorLang } from '../src/lib/i18n'
import { call, createOrg, env, memberToken } from './helpers'

const from = (headers: Record<string, string>) => visitorLang(new Request('https://charitybox.com/', { headers }))

describe('idioma del visitante', () => {
  it('América Latina y España ven español; el resto, inglés', () => {
    for (const c of ['AR', 'MX', 'UY', 'BR', 'ES']) expect(from({ 'cf-ipcountry': c })).toBe('es')
    for (const c of ['US', 'IL', 'GB', 'FR']) expect(from({ 'cf-ipcountry': c })).toBe('en')
  })
  it('lo que la persona eligió vale más que el país', () => {
    expect(from({ 'cf-ipcountry': 'US', cookie: 'a=1; cb_lang=es' })).toBe('es')
    expect(from({ 'cf-ipcountry': 'AR', cookie: 'cb_lang=en' })).toBe('en')
    expect(from({ 'cf-ipcountry': 'AR', cookie: 'cb_lang=fr' })).toBe('es')
  })
  it('si no se sabe el país usa el idioma del navegador', () => {
    expect(from({ 'cf-ipcountry': 'XX', 'accept-language': 'en-US,en;q=0.9' })).toBe('en')
    expect(from({ 'accept-language': 'es-AR,es' })).toBe('es')
    expect(from({})).toBe('es')
  })
})

describe('mensajes de la API en inglés', () => {
  it('todos los mensajes del código tienen traducción', () => {
    const files = ['src/index.ts', ...['src/routes', 'src/lib'].flatMap((d) => readdirSync(d).map((f) => `${d}/${f}`))].filter((f) => !f.endsWith('i18n.ts'))
    const missing: string[] = []
    let seen = 0
    for (const f of files) {
      const code = readFileSync(f, 'utf8')
      const calls = [
        /\bfail\(\d+, (['`])(.+?)\1\)/g, /\binvalid\('\w+', (['`])(.+?)\1\)/g, /\bmessage: (?:tr\()?(['`])(.+?)\1/g,
        /\.(?:min|max|regex|email|url|refine)\(.*?, (['`])([A-ZÁÉÍÓÚ][^'`]*\.)\1/g,
      ]
      for (const re of calls) {
        for (const m of code.matchAll(re)) {
          seen++
          const msg = m[2].replace(/\$\{[^}]*\}/g, '5')
          if (translate(msg, 'en') === msg) missing.push(`${f}: ${m[2]}`)
        }
      }
    }
    expect(missing).toEqual([])
    expect(seen).toBeGreaterThan(40)
  })

  it('responde en el idioma que pide la aplicación', async () => {
    const body = { name: '', email: 'x', password: 'corta', password_confirmation: 'corta', organization_name: 'Ab' }
    const en = await call('POST', '/auth/register', { body, headers: { 'Accept-Language': 'en' } })
    expect(en.json.errors.email[0]).toBe('Enter a valid email.')
    expect(en.json.errors.organization_name[0]).toBe('The organization name is required (at least 3 characters).')
    const es = await call('POST', '/auth/register', { body })
    expect(es.json.errors.email[0]).toBe('Ingresá un email válido.')
  })
})

describe('institución en inglés', () => {
  it('se registra en inglés, con su primera alcancía en inglés, y puede cambiar el idioma', async () => {
    const r = await call('POST', '/auth/register', {
      body: { name: 'Dana', email: 'dana@example.com', password: 'Clave-Segura-2026', password_confirmation: 'Clave-Segura-2026', organization_name: 'Beth Shalom', locale: 'en' },
    })
    expect(r.status).toBe(201)
    const pub = await call('GET', '/public/organizations/beth-shalom')
    expect(pub.json.campaigns[0]).toMatchObject({ title: 'General fund', slug: 'general' })

    expect((await call('GET', '/organizations/beth-shalom/dashboard', { token: r.json.token })).json.organization.locale).toBe('en')
    expect((await call('PUT', '/organizations/beth-shalom', { token: r.json.token, body: { locale: 'es' } })).status).toBe(200)
    expect((await call('PUT', '/organizations/beth-shalom', { token: r.json.token, body: { locale: 'fr' } })).status).toBe(422)
    expect((await env.DB.prepare("SELECT locale FROM organizations WHERE slug = 'beth-shalom'").first<any>()).locale).toBe('es')
  })

  it('exporta las donaciones con los títulos en el idioma de quien las baja', async () => {
    const org = await createOrg()
    const { token } = await memberToken(org.id, 'owner')
    expect((await call('GET', `/organizations/${org.slug}/donations/export`, { token, headers: { 'Accept-Language': 'en' } })).text).toContain('Date,Box,Donor')
    expect((await call('GET', `/organizations/${org.slug}/donations/export`, { token })).text).toContain('Fecha,Alcancía,Donante')
  })
})
