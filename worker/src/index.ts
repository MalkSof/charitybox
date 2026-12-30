import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import type { AppEnv, Env } from './env'
import { runDailyJobs } from './cron'
import { APP_ICON_PATHS, appIconResponse } from './lib/appIcon'
import { ValidationError } from './lib/errors'
import { apiLang, translate } from './lib/i18n'
import { pageResponse, withBaseDomain } from './pages'
import { adminRoutes } from './routes/admin'
import { authRoutes } from './routes/auth'
import { panelRoutes } from './routes/panel'
import { publicRoutes } from './routes/public'
import { webhookRoutes } from './routes/webhooks'

export const app = new Hono<AppEnv>().basePath('/api')

// Sin dominio propio todavía (BASE_DOMAIN vacío): se usa el host de workers.dev con el que llega
// el pedido, y las alcancías quedan en /i/{slug}. Solo se aceptan hosts *.workers.dev.
app.use('*', async (c, next) => {
  if (!withBaseDomain(c.env, new URL(c.req.url).hostname)) return c.json({ message: 'Falta configurar BASE_DOMAIN.' }, 503)
  await next()
})

// Headers de seguridad para todas las respuestas de la API
app.use('*', async (c, next) => {
  await next()
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Frame-Options', 'DENY')
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  // Los buscadores tienen que mostrar las páginas, no los datos sueltos (los logos sí pueden aparecer).
  if (!c.req.path.startsWith('/api/public/logos/')) c.header('X-Robots-Tag', 'noindex')
  if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store')
})

// La SPA usa la API en el mismo dominio. CORS solo para la app móvil (Capacitor) y desarrollo.
// Sin cookies: la autenticación es por token Bearer.
app.use('*', (c, next) =>
  cors({
    origin: (origin) => (c.env.CORS_ORIGINS.split(',').map((s) => s.trim()).includes(origin) ? origin : null),
    allowHeaders: ['Authorization', 'Content-Type', 'Accept'],
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    maxAge: 600,
  })(c, next),
)

app.get('/health', (c) => c.json({ ok: true }))
app.route('/', publicRoutes)
app.route('/', authRoutes)
app.route('/', webhookRoutes)
app.route('/', adminRoutes)
app.route('/', panelRoutes)

app.notFound((c) => c.json({ message: 'No encontrado.' }, 404))

app.onError((err, c) => {
  const tr = (m: string) => translate(m, apiLang(c.req.raw))
  if (err instanceof ValidationError) {
    const errors = Object.fromEntries(Object.entries(err.errors).map(([k, list]) => [k, list.map(tr)]))
    return c.json({ message: tr(err.message), errors }, 422)
  }
  if (err instanceof HTTPException) return c.json({ message: tr(err.message) }, err.status)
  // Nunca se devuelven detalles internos al usuario
  console.error('Error no controlado', err instanceof Error ? err.message : err)
  return c.json({ message: tr('Ocurrió un error. Probá de nuevo en unos minutos.') }, 500)
})

export default {
  fetch(req: Request, env: Env, ctx: ExecutionContext) {
    if (env.ASSETS && APP_ICON_PATHS.has(new URL(req.url).pathname)) return appIconResponse(req, env)
    if (env.ASSETS && !new URL(req.url).pathname.startsWith('/api/')) return pageResponse(req, env)
    return app.fetch(req, env, ctx)
  },
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runDailyJobs(env))
  },
} satisfies ExportedHandler<Env>
