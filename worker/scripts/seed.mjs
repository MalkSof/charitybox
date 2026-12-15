// Datos de demostración para desarrollo local. Imprime SQL por stdout:
//   npm run db:seed:local
// No usar en producción: las contraseñas de demo son públicas.
import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto'

const PASSWORD = process.env.SEED_PASSWORD || 'Demo-Charity-2026'
const ITER = 100000

function hash(pw) {
  const salt = randomBytes(16)
  const h = pbkdf2Sync(pw, salt, ITER, 32, 'sha256')
  return `pbkdf2_sha256$${ITER}$${salt.toString('base64')}$${h.toString('base64')}`
}
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`)
const now = new Date().toISOString()
const daysAgo = (d) => new Date(Date.now() - d * 86400_000).toISOString()

const out = []
out.push(`INSERT INTO users (id, name, email, password_hash, is_superadmin, created_at, updated_at) VALUES
  (1, 'Demo', 'demo@charitybox.test', ${q(hash(PASSWORD))}, 0, ${q(now)}, ${q(now)}),
  (2, 'Admin plataforma', 'admin@charitybox.test', ${q(hash(PASSWORD))}, 1, ${q(now)}, ${q(now)});`)

out.push(`INSERT INTO organizations (id, uuid, name, slug, description, primary_color, contact_email, thank_you_message, created_at, updated_at) VALUES
  (1, ${q(randomUUID())}, 'Comunidad Demo', 'demo', 'Una institución de ejemplo para probar CharityBox.', '#0f766e', 'contacto@demo.test', '¡Gracias por tu tzedaká!', ${q(now)}, ${q(now)});`)
out.push(`INSERT INTO organization_user (organization_id, user_id, role, created_at) VALUES (1, 1, 'owner', ${q(now)});`)

out.push(`INSERT INTO campaigns (id, organization_id, title, slug, description, goal_amount_cents, suggested_amounts, sort_order, created_at, updated_at) VALUES
  (1, 1, 'Tzedaká general', 'general', 'Ayudanos a sostener la comunidad.', NULL, '[1000,2500,5000,10000]', 0, ${q(now)}, ${q(now)}),
  (2, 1, 'Comedor comunitario', 'comedor', 'Viandas para 200 familias por semana.', 50000000, '[2000,5000,10000,20000]', 1, ${q(now)}, ${q(now)});`)

const names = ['Leo', 'Sara', 'David', 'Rivka', 'Moshe', 'Ana', null, 'Iosef']
for (let i = 0; i < 24; i++) {
  const ts = daysAgo(i * 1.3)
  const status = i % 7 === 3 ? 'pending' : i % 11 === 5 ? 'rejected' : 'approved'
  const name = names[i % names.length]
  const email = name ? `${name.toLowerCase()}@example.com` : null
  out.push(
    `INSERT INTO donations (uuid, organization_id, campaign_id, amount_cents, donor_name, donor_email, is_anonymous, status, paid_at, created_at, updated_at) VALUES (${q(randomUUID())}, 1, ${1 + (i % 2)}, ${(1 + (i % 5)) * 250000}, ${q(name)}, ${q(email)}, ${name ? 0 : 1}, '${status}', ${status === 'approved' ? q(ts) : 'NULL'}, ${q(ts)}, ${q(ts)});`,
  )
}

console.log(out.join('\n'))
