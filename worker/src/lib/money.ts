import type { Env } from '../env'
import type { Row } from './db'

/** Mínimo, máximo y montos sugeridos por moneda. Todas usan dos decimales: Stripe recibe centavos. */
const STRIPE_LIMITS: Record<string, { min: number; max: number; suggested: number[] }> = {
  USD: { min: 1, max: 50_000, suggested: [10, 25, 50, 100] },
  EUR: { min: 1, max: 50_000, suggested: [10, 25, 50, 100] },
  GBP: { min: 1, max: 50_000, suggested: [10, 25, 50, 100] },
  CAD: { min: 1, max: 50_000, suggested: [10, 25, 50, 100] },
  AUD: { min: 1, max: 50_000, suggested: [10, 25, 50, 100] },
  NZD: { min: 1, max: 50_000, suggested: [10, 25, 50, 100] },
  CHF: { min: 1, max: 50_000, suggested: [10, 25, 50, 100] },
  BRL: { min: 5, max: 250_000, suggested: [25, 50, 100, 250] },
  MXN: { min: 20, max: 900_000, suggested: [100, 250, 500, 1000] },
  ILS: { min: 5, max: 180_000, suggested: [36, 100, 180, 360] },
}
export const STRIPE_CURRENCIES = Object.keys(STRIPE_LIMITS)
const ARS_SUGGESTED = [1000, 2500, 5000, 10000]

export function currencyLimits(env: Env, currency: string) {
  return STRIPE_LIMITS[currency] ?? { min: Number(env.MIN_DONATION), max: Number(env.MAX_DONATION), suggested: ARS_SUGGESTED }
}

export const moneyText = (amount: number, currency: string) => (currency === 'ARS' ? `$${amount}` : `${amount} ${currency}`)

/**
 * Países para elegir al crear la institución, con su moneda habitual y si Stripe deja abrir una cuenta ahí
 * y recibir donaciones (stripe.com/global, revisado el 2026-12-30). "ZZ" = otro país.
 */
export const COUNTRIES: Record<string, { currency: string; stripe: boolean }> = {
  AR: { currency: 'ARS', stripe: false },
  ...Object.fromEntries(
    ['AT', 'BE', 'BG', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES',
      'CZ', 'DK', 'HU', 'NO', 'PL', 'RO', 'SE'].map((c) => [c, { currency: 'EUR', stripe: true }]),
  ),
  ...Object.fromEntries(['US', 'JP', 'MY', 'SG', 'AE'].map((c) => [c, { currency: 'USD', stripe: true }])),
  AU: { currency: 'AUD', stripe: true },
  BR: { currency: 'BRL', stripe: true },
  CA: { currency: 'CAD', stripe: true },
  CH: { currency: 'CHF', stripe: true },
  GB: { currency: 'GBP', stripe: true },
  GI: { currency: 'GBP', stripe: true },
  LI: { currency: 'CHF', stripe: true },
  MX: { currency: 'MXN', stripe: true },
  NZ: { currency: 'NZD', stripe: true },
  ...Object.fromEntries(
    ['BO', 'CL', 'CO', 'CR', 'EC', 'GT', 'IL', 'PA', 'PY', 'PE', 'UY', 'VE', 'ZA', 'ZZ'].map((c) => [c, { currency: 'USD', stripe: false }]),
  ),
}

/** MercadoPago es solo para instituciones de Argentina; las de afuera cobran con Stripe. */
export const canUseMercadoPago = (org: Row) => org.country === 'AR'

export interface PaymentMethod {
  provider: 'mercadopago' | 'stripe'
  currency: string
}

/** Medios de pago con los que hoy se puede donar a la institución. */
export function paymentMethods(env: Env, org: Row): PaymentMethod[] {
  const list: PaymentMethod[] = []
  if (canUseMercadoPago(org) && org.mp_access_token_enc) list.push({ provider: 'mercadopago', currency: env.CURRENCY })
  if (org.stripe_key_enc) list.push({ provider: 'stripe', currency: org.stripe_currency })
  return list
}
