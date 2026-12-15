export const now = () => new Date().toISOString()

export const addMonths = (iso: string | Date, months: number) => {
  const d = new Date(iso)
  d.setUTCMonth(d.getUTCMonth() + months)
  return d.toISOString()
}

export const uuid = () => crypto.randomUUID()

export const toCents = (amount: number) => Math.round(amount * 100)
export const fromCents = (cents: number | null | undefined) => (cents == null ? null : cents / 100)

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function maskEmail(email: string | null): string | null {
  if (!email || !email.includes('@')) return null
  const [user, domain] = email.split('@')
  return user.slice(0, 2) + '•'.repeat(Math.max(1, user.length - 2)) + '@' + domain
}

export function normalizeDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].replace(/\.$/, '')
}

export function csvCell(v: unknown): string {
  let s = v == null ? '' : String(v)
  // Evita inyección de fórmulas al abrir en Excel
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}
