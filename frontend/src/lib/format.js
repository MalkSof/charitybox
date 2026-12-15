const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
export const fmtMoney = (n) => money.format(Number(n || 0))
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '—')
export const pct = (raised, goal) => (goal ? Math.min(100, Math.round((Number(raised) / Number(goal)) * 100)) : null)

export const STATUS_LABELS = {
  approved: ['Aprobada', 'bg-emerald-100 text-emerald-700'],
  pending: ['Pendiente', 'bg-amber-100 text-amber-700'],
  in_process: ['En proceso', 'bg-amber-100 text-amber-700'],
  rejected: ['Rechazada', 'bg-red-100 text-red-700'],
  cancelled: ['Cancelada', 'bg-stone-100 text-stone-600'],
  refunded: ['Devuelta', 'bg-stone-100 text-stone-600'],
  charged_back: ['Contracargo', 'bg-red-100 text-red-700'],
}
