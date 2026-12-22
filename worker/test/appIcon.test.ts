import { describe, expect, it } from 'vitest'
import { appIconResponse } from '../src/lib/appIcon'
import { putLogo } from '../src/lib/logos'
import { createOrg, env } from './helpers'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
const assets = { fetch: async () => new Response('estatico') } as unknown as Fetcher
const get = (url: string) => appIconResponse(new Request(url), { ...env, ASSETS: assets })

describe('ícono y manifest de la web app según el host', () => {
  it('en el subdominio de una institución usa su nombre, color e ícono', async () => {
    await putLogo(env, 'icono-1.png', PNG, 'image/png')
    const org = await createOrg({ slug: 'anoji', custom: { name: 'Anoji', primary_color: '#263b49', icon_key: 'icono-1.png' } })

    const m = await (await get(`https://${org.slug}.charitybox.com/manifest.webmanifest`)).json<any>()
    expect(m).toMatchObject({ name: 'Anoji', short_name: 'Anoji', start_url: '/', theme_color: '#263b49' })
    expect(m.icons[0]).toMatchObject({ src: '/api/public/logos/icono-1.png', type: 'image/png' })

    const icon = await get(`https://${org.slug}.charitybox.com/apple-touch-icon.png`)
    expect(icon.headers.get('Content-Type')).toBe('image/png')
    expect(new Uint8Array(await icon.arrayBuffer())).toEqual(PNG)
  })

  it('sin ícono propio usa los de CharityBox, y fuera de un subdominio sirve los archivos estáticos', async () => {
    const org = await createOrg({ slug: 'sin-icono' })
    const m = await (await get(`https://${org.slug}.charitybox.com/manifest.webmanifest`)).json<any>()
    expect(m.icons.map((i: any) => i.src)).toEqual(['/icon-192.png', '/icon-512.png'])
    expect(await (await get(`https://${org.slug}.charitybox.com/apple-touch-icon.png`)).text()).toBe('estatico')
    expect(await (await get('https://charitybox.com/manifest.webmanifest')).text()).toBe('estatico')
    expect(await (await get('https://noexiste.charitybox.com/manifest.webmanifest')).text()).toBe('estatico')
  })
})
