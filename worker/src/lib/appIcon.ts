import type { Env } from '../env'
import { getLogo } from './logos'
import { orgFromHost } from './tenant'

/**
 * El manifest de la web app y el ícono de iOS dependen del host: en {institucion}.charitybox.app
 * el celular instala la alcancía con su nombre e ícono; en cualquier otro host, los de CharityBox.
 */
export const APP_ICON_PATHS = new Set(['/manifest.webmanifest', '/apple-touch-icon.png'])

export async function appIconResponse(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url)
  const org = await orgFromHost(env, url.hostname).catch(() => null)
  if (!org) return env.ASSETS!.fetch(req)
  const icon = org.icon_key ? `/api/public/logos/${encodeURIComponent(org.icon_key)}` : null
  const headers = { 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' }

  if (url.pathname === '/apple-touch-icon.png') {
    const logo = org.icon_key ? await getLogo(env, org.icon_key) : null
    if (!logo) return env.ASSETS!.fetch(req)
    return new Response(logo.body, { headers: { ...headers, 'Content-Type': logo.mime } })
  }

  const manifest = {
    name: org.name,
    short_name: org.name.length > 14 ? org.name.slice(0, 14) : org.name,
    description: org.locale === 'en' ? `Donation box for ${org.name}` : `Alcancía digital de ${org.name}`,
    lang: org.locale === 'en' ? 'en-US' : 'es-AR',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#fafaf9',
    theme_color: org.primary_color,
    icons: icon
      ? [{ src: icon, sizes: '512x512', type: 'image/png', purpose: 'any' }]
      : [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
  }
  return new Response(JSON.stringify(manifest), { headers: { ...headers, 'Content-Type': 'application/manifest+json' } })
}
