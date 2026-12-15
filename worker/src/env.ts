export interface Env {
  DB: D1Database
  /** Opcional: sin el bucket R2 la subida de logos queda deshabilitada */
  LOGOS?: R2Bucket
  ASSETS?: Fetcher
  AUTH_LIMITER?: RateLimit
  DONATION_LIMITER?: RateLimit
  PUBLIC_LIMITER?: RateLimit

  ENVIRONMENT: string
  BASE_DOMAIN: string
  SCHEME: string
  /** "false" mientras no haya dominio propio con wildcard (ej. en workers.dev): las alcancías quedan en /i/{slug} */
  SUBDOMAINS?: string
  CNAME_TARGET: string
  CUSTOM_DOMAIN_PRICE: string
  CUSTOM_DOMAIN_MONTHS: string
  CURRENCY: string
  MIN_DONATION: string
  MAX_DONATION: string
  ADS_ENABLED: string
  AD_BRAND: string
  AD_HEADLINE: string
  AD_CTA: string
  AD_URL: string
  MP_API_URL: string
  MP_AUTH_URL: string
  MP_CLIENT_ID: string
  CF_ZONE_ID: string
  CORS_ORIGINS: string
  /** URL del panel/landing. Por defecto {SCHEME}://{BASE_DOMAIN} */
  APP_URL?: string

  // Secretos
  ENCRYPTION_KEY: string
  MP_CLIENT_SECRET?: string
  MP_PLATFORM_ACCESS_TOKEN?: string
  MP_WEBHOOK_SECRET?: string
  CF_API_TOKEN?: string
}

export interface User {
  id: number
  name: string
  email: string
  is_superadmin: number
}

export type AppEnv = {
  Bindings: Env
  Variables: { user: User; tokenId: number }
}

export const RESERVED_SLUGS = new Set([
  'www', 'api', 'app', 'admin', 'panel', 'mail', 'smtp', 'ftp', 'static', 'cdn', 'assets', 'blog',
  'help', 'ayuda', 'soporte', 'support', 'status', 'docs', 'malka', 'malkadigital', 'charitybox',
  'login', 'registro', 'dev', 'staging', 'domains',
])

export const DEFAULT_SUGGESTED = [1000, 2500, 5000, 10000]

/** Permisos por rol. El código consulta permisos, nunca roles. Ver docs/seguridad/matriz-permisos.md */
export const ROLES: Record<string, string[]> = {
  owner: [
    'dashboard.ver', 'alcancias.ver', 'alcancias.crear', 'alcancias.editar', 'alcancias.eliminar',
    'donaciones.ver', 'donaciones.exportar', 'institucion.editar', 'mercadopago.gestionar',
    'equipo.gestionar', 'dominio.gestionar',
  ],
  admin: [
    'dashboard.ver', 'alcancias.ver', 'alcancias.crear', 'alcancias.editar', 'alcancias.eliminar',
    'donaciones.ver', 'donaciones.exportar', 'institucion.editar',
  ],
  viewer: ['dashboard.ver', 'alcancias.ver', 'donaciones.ver'],
}

export const DONATION_STATUSES = ['pending', 'approved', 'in_process', 'rejected', 'cancelled', 'refunded', 'charged_back'] as const

export const isLocal = (env: Env) => env.ENVIRONMENT === 'local' || env.ENVIRONMENT === 'test'

export function adsConfig(env: Env) {
  return {
    enabled: env.ADS_ENABLED !== 'false',
    brand: env.AD_BRAND,
    headline: env.AD_HEADLINE,
    cta: env.AD_CTA,
    url: env.AD_URL,
  }
}

export const appUrl = (env: Env) => (env.APP_URL || `${env.SCHEME}://${env.BASE_DOMAIN}`).replace(/\/$/, '')
