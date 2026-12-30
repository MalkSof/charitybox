# CharityBox

Alcancía digital **gratuita** para instituciones (shules, escuelas, comedores, fundaciones),
conectada a **MercadoPago** (Argentina) y **Stripe** (todo el mundo). Es un SaaS multi-institución de Malka Digital:

- Cada institución se registra y queda publicada automáticamente en **`{institucion}.charitybox.com`**.
- Las donaciones van **directo a la cuenta de MercadoPago o Stripe de la institución** (sin comisión de la plataforma).
- La plataforma es gratis y se sostiene con **publicidad de Malka Digital** en cada alcancía.
- Lo único pago es el **dominio personalizado** (`donar.tuinstitucion.org`), que la institución paga desde el panel con MercadoPago a la cuenta de la plataforma.

## Estructura

| Carpeta | Qué es |
|---|---|
| `worker/` | API en TypeScript (Hono) sobre **Cloudflare Workers**, con D1 (base SQLite), R2 (logos), Rate Limiting y Cron. Multi-tenant, MercadoPago, auditoría. |
| `frontend/` | SPA en Vue 3 + Vite + Tailwind. PWA instalable y lista para empaquetar con Capacitor (Android/iOS). El Worker la sirve como estáticos. |
| `docs/seguridad/` | Matriz de permisos y clasificación de datos (ISO 27001). |

Todo corre en un único Worker: `/api/*` es la API y el resto es la SPA. En `charitybox.com` muestra la
landing y el panel; en `{slug}.charitybox.com` o en un dominio propio, la alcancía pública de esa institución.

## Funcionalidades

**Alcancía pública**: alcancías/campañas con meta y barra de progreso, montos sugeridos,
monto libre, donación anónima, dedicatoria, últimos aportes, pago con Checkout Pro de MercadoPago,
página de gracias que confirma el pago, banner de Malka Digital.

**Panel de la institución**: dashboard (recaudado, mes, donantes, gráfico de 12 meses, link para
compartir por WhatsApp), alcancías (CRUD), donaciones (filtros, paginado, export CSV),
MercadoPago (conexión OAuth en un clic o Access Token manual), personalización (logo, color,
mensaje de agradecimiento), equipo con roles (dueño / administrador / solo consulta) y dominio propio
(pago → CNAME → verificación).

**Admin de plataforma**: listado de instituciones, recaudación, estado de MercadoPago y de dominios
pagos, suspensión de instituciones.

## Desarrollo local

Necesitás Node 22.

```bash
cd frontend && npm install && cp .env.example .env && npm run build && cd ..
cd worker && npm install && cp .dev.vars.example .dev.vars
```

En `worker/.dev.vars` generá una `ENCRYPTION_KEY` (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`).
Después:

```bash
cd worker
npm run db:migrate:local
npm run db:seed:local    # institución "demo" y usuarios de prueba
npm run dev              # http://localhost:8787 (API + SPA)
```

Para trabajar en el frontend con recarga en caliente, dejá `npm run dev` del worker corriendo y en otra
terminal `cd frontend && npm run dev` (http://localhost:5173, manda `/api` al worker).

- Usuario demo `demo@charitybox.test` / `Demo-Charity-2026` (superadmin: `admin@charitybox.test`, misma clave). Solo para desarrollo.
- Alcancía de una institución en local: http://localhost:8787/i/demo

Tests (usan la base D1 local real y simulan MercadoPago y Cloudflare):

```bash
cd worker && npm test && npm run typecheck
```

## Publicar en Cloudflare

### Opción rápida: desde GitHub, sin instalar nada

En el panel de Cloudflare: *Workers & Pages → Crear → Importar un repositorio* y elegí este repo.

| Campo | Valor |
|---|---|
| Nombre del proyecto | `charitybox` (igual que `name` en `wrangler.jsonc`) |
| Directorio raíz | `worker` |
| Comando de build | `npm run cf:build` |
| Comando de deploy | `npm run cf:deploy` |

En el primer deploy Cloudflare crea la base D1 sola y le aplica las migraciones. Después, en
*Configuración → Variables y secretos*, agregá el secreto `ENCRYPTION_KEY` (una frase secreta de 32
caracteres o más; guardala en un gestor de contraseñas: si se pierde, hay que volver a conectar
MercadoPago en cada institución). Sin dominio propio la app queda en `charitybox.<tu-usuario>.workers.dev`
y cada alcancía en `/i/<institucion>`. Los logos se guardan en D1; si preferís R2, activalo
y descomentá `r2_buckets` en `wrangler.jsonc`.

### Opción manual: con Wrangler

Una vez, con una cuenta de Cloudflare donde esté la zona `charitybox.com`:

```bash
cd worker
npx wrangler login
npx wrangler d1 create charitybox          # copiá el database_id en wrangler.jsonc
npx wrangler r2 bucket create charitybox-logos
npm run db:migrate:remote
```

Secretos (nunca van al repositorio):

```bash
npx wrangler secret put ENCRYPTION_KEY            # 32 bytes en base64
npx wrangler secret put MP_PLATFORM_ACCESS_TOKEN  # cuenta de Malka Digital que cobra los dominios
npx wrangler secret put MP_WEBHOOK_SECRET         # firma de webhooks de MercadoPago
npx wrangler secret put MP_CLIENT_SECRET          # si usás OAuth de MercadoPago
npx wrangler secret put CF_API_TOKEN              # permiso "SSL and Certificates: Edit" en la zona
```

En `wrangler.jsonc` completá `MP_CLIENT_ID`, `CF_ZONE_ID`, descomentá `routes` y publicá:

```bash
npm run deploy    # compila el frontend y sube el Worker
```

**DNS y dominios**

- `charitybox.com` y `*.charitybox.com`: registros proxied (naranja) a cualquier IP (ej. `192.0.2.1`); el Worker
  los atiende por las rutas `charitybox.com/*` y `*.charitybox.com/*`. Cloudflare emite el certificado wildcard.
- Dominios propios (**Cloudflare for SaaS**): en *SSL/TLS → Custom Hostnames* activá el servicio, creá
  `domains.charitybox.com` (proxied) y configuralo como *fallback origin*. La institución apunta su CNAME a
  `domains.charitybox.com`; cuando paga y verifica, la API crea el custom hostname y Cloudflare emite el
  certificado. La ruta `*/*` hace que el Worker atienda esos dominios. Los primeros 100 son gratis, después USD 0,10/mes c/u.
- Cron diario (`17 6 * * *`): vence dominios impagos (y borra su custom hostname), renueva tokens OAuth de
  MercadoPago, concilia donaciones pendientes y limpia sesiones vencidas.

**Plan**: alcanza con Workers Free para empezar, pero conviene **Workers Paid (USD 5/mes)**: el hash de
contraseñas (PBKDF2) usa más CPU que los 10 ms del plan gratis y el login puede fallar con mucha carga.

### Si no conseguís charitybox.com

El dominio es configuración, no código: cambiá `BASE_DOMAIN` y `CNAME_TARGET` (`worker/wrangler.jsonc`),
las rutas, y `VITE_BASE_DOMAIN` (frontend) por el dominio que compres.

## MercadoPago

1. **Cobro de donaciones**: cada institución conecta su cuenta.
   - Con OAuth (recomendado): creá una aplicación en *MercadoPago Developers*, cargá `MP_CLIENT_ID` y
     `MP_CLIENT_SECRET`, y registrá la redirect URI `https://charitybox.com/api/mercadopago/oauth/callback`.
     Aparece el botón "Conectar con MercadoPago".
   - Sin OAuth: la institución pega su Access Token de producción (se verifica y se guarda cifrado).
2. **Webhooks**: las preferencias usan `notification_url` = `https://charitybox.com/api/webhooks/mercadopago/...`.
   Configurá `MP_WEBHOOK_SECRET` para validar la firma `x-signature`. La API nunca confía en el
   cuerpo de la notificación: consulta el pago a MercadoPago y verifica referencia y monto.
3. **Dominios pagos**: `MP_PLATFORM_ACCESS_TOKEN` es la cuenta de Malka Digital que cobra
   `CUSTOM_DOMAIN_PRICE` cada `CUSTOM_DOMAIN_MONTHS` meses.

## Idiomas y buscadores

- **Español o inglés**: desde América Latina y España se abre en español; desde el resto, en inglés (`worker/src/lib/i18n.ts`). Cada persona lo puede cambiar y se recuerda.
- **Textos**: van juntos en el código, `t('Donar', 'Donate')` (`frontend/src/lib/i18n.js`). Los errores de la API se escriben en español y se traducen en
  `worker/src/lib/i18n.ts`; un test avisa si falta alguno. El panel de la plataforma (`/admin`) está solo en español.
- **HTML**: lo arma el Worker (`worker/src/pages.ts`) con título, descripción, vista previa, datos estructurados y contenido. La portada y las guías se
  dibujan en el build (`frontend/scripts/prerender.mjs`).
- **Direcciones**: `/es` y `/en` son las que se indexan, en la plataforma y en cada alcancía. `/` muestra el idioma del visitante.
- **Sumar una página pública**: agregala en `frontend/src/content/pages.js` y su texto en `guides.js`. Entra sola en las rutas y en `/sitemap.xml`.
- **Alcancías en buscadores**: se indexan las que ya pueden cobrar. Las que no conectaron su cuenta, la de muestra y el panel, no.

## Stripe

Cada institución usa **su propia cuenta de Stripe**: no hace falta una cuenta ni claves de la plataforma.

- **Quién puede usar qué**: las de Argentina (`organizations.country = 'AR'`), MercadoPago, Stripe o los dos. Las de afuera, solo Stripe.
- **Conexión**: el dueño crea en Stripe una clave restringida (`rk_live_…`) con *Checkout Sessions: Write* y *Webhook Endpoints: Write*, y la
  pega en *Panel → Cobros*. Al guardarla se abre y se cierra un cobro mínimo para probarla, y se registra el webhook solo. Las claves `sk_` se rechazan.
- **Países**: Stripe no abre cuentas en todos lados (por ejemplo, no en Argentina ni en Israel). La lista está en `worker/src/lib/money.ts`; revisala contra https://stripe.com/global.
- **Webhooks**: llegan a `/api/webhooks/stripe/{uuid de la institución}` y se valida `Stripe-Signature` con el secreto de esa institución.
  El cron diario concilia los que se pierdan.
- **Monedas**: cada institución tiene una moneda principal (metas y montos sugeridos). Lo donado en otra moneda se muestra aparte, nunca sumado.
- **Probar**: con una clave `rk_test_…` la alcancía avisa que está en modo de prueba. Esas donaciones se anulan al cargar la clave real o desconectar.

## App móvil

El frontend ya es PWA (se instala desde el navegador). Para publicar en tiendas con Capacitor:

```bash
cd frontend
npm install @capacitor/android @capacitor/ios
npx cap add android   # y/o: npx cap add ios
VITE_API_URL=https://charitybox.com/api npm run build
npx cap sync
npx cap open android
```

La app abre en modo plataforma (landing + panel), ideal para que las instituciones sigan sus
donaciones desde el celular. El Worker acepta CORS solo de los orígenes de `CORS_ORIGINS`.

## Comandos útiles

Ver `docs/seguridad/matriz-permisos.md` para dar permisos de superadmin y revisar accesos.
