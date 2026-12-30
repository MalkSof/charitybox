import { lang, locale, t } from './i18n'

const formats = {}
/** Pesos sin centavos; las demás monedas los muestran solo si hay. */
export function fmtMoney(n, currency = 'ARS') {
  formats[currency] ??= new Intl.NumberFormat(locale, {
    style: 'currency', currency, ...(currency === 'ARS' ? { maximumFractionDigits: 0 } : { trailingZeroDisplay: 'stripIfInteger' }),
  })
  return formats[currency].format(Number(n || 0))
}
export const fmtNumber = (n, decimals = 0) => Number(n || 0).toLocaleString(locale, { maximumFractionDigits: decimals })
/** Símbolo corto: "$", "€", "₪". */
export const currencySymbol = (currency) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency').value
export const currencyName = (currency) => new Intl.DisplayNames([lang], { type: 'currency' }).of(currency)
export const PROVIDER_NAMES = { mercadopago: 'MercadoPago', stripe: 'Stripe' }
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : '—')
const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
/** "hace 5 minutos", "ayer", "hace 3 días"; pasado el mes, la fecha. */
export function fmtAgo(d) {
  if (!d) return ''
  const min = Math.max(0, Math.round((Date.now() - new Date(d)) / 60000))
  if (min < 1) return t('recién', 'just now')
  if (min < 60) return relative.format(-min, 'minute')
  if (min < 1440) return relative.format(-Math.floor(min / 60), 'hour')
  return min < 43200 ? relative.format(-Math.floor(min / 1440), 'day') : fmtDate(d)
}
export const pct = (raised, goal) => (goal ? Math.min(100, Math.round((Number(raised) / Number(goal)) * 100)) : null)

export const STATUS_LABELS = {
  approved: [t('Aprobada', 'Approved'), 'bg-emerald-100 text-emerald-700'],
  pending: [t('Pendiente', 'Pending'), 'bg-amber-100 text-amber-700'],
  in_process: [t('En proceso', 'Processing'), 'bg-amber-100 text-amber-700'],
  rejected: [t('Rechazada', 'Declined'), 'bg-red-100 text-red-700'],
  cancelled: [t('Cancelada', 'Canceled'), 'bg-stone-100 text-stone-600'],
  refunded: [t('Devuelta', 'Refunded'), 'bg-stone-100 text-stone-600'],
  charged_back: [t('Contracargo', 'Charged back'), 'bg-red-100 text-red-700'],
}
