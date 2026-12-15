# CharityBox

Alcancía digital **gratuita** para instituciones (shules, escuelas, comedores, fundaciones),
conectada a **MercadoPago**. Es un SaaS multi-institución de Malka Digital:

- Cada institución se registra y queda publicada automáticamente en **`{institucion}.charitybox.com`**.
- Las donaciones van **directo a la cuenta de MercadoPago de la institución** (sin comisión de la plataforma).
- La plataforma es gratis y se sostiene con **publicidad de Malka Digital** en cada alcancía.
- Lo único pago es el **dominio personalizado** (`donar.tuinstitucion.org`), que la institución paga desde el panel con MercadoPago a la cuenta de la plataforma.

## Estructura

| Carpeta | Qué es |
|---|---|
| `backend/` | API REST en Laravel 13 + Sanctum (tokens). Multi-tenant, MercadoPago, auditoría. |
| `frontend/` | SPA en Vue 3 + Vite + Tailwind. PWA instalable y lista para empaquetar con Capacitor (Android/iOS). |
| `deploy/` | Ejemplo de Caddy con subdominios wildcard y TLS on-demand para dominios propios. |
| `docs/seguridad/` | Matriz de permisos y clasificación de datos (ISO 27001). |

La misma SPA sirve todo: en `charitybox.com` muestra la landing y el panel; en
`{slug}.charitybox.com` o en un dominio propio muestra la alcancía pública de esa institución.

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

```bash
cd backend
composer install
cp .env.example .env && php artisan key:generate
php artisan migrate --seed   # crea la institución "demo" y usuarios de prueba
php artisan storage:link
php artisan serve            # http://localhost:8000
```

```bash
cd frontend
npm install
cp .env.example .env
npm run dev                  # http://localhost:5173
```

- Landing y panel: http://localhost:5173 — usuario demo `demo@charitybox.test` / `Demo-Charity-2026`
  (superadmin: `admin@charitybox.test`, misma clave). Solo para desarrollo.
- Alcancía de una institución en local: http://localhost:5173/i/demo
- Para probar subdominios reales, apuntá `demo.charitybox.test` a 127.0.0.1, y poné
  `VITE_BASE_DOMAIN=charitybox.test` / `CHARITYBOX_BASE_DOMAIN=charitybox.test`.

Tests: `cd backend && php artisan test`

## MercadoPago

1. **Cobro de donaciones**: cada institución conecta su cuenta.
   - Con OAuth (recomendado): creá una aplicación en *MercadoPago Developers*, cargá
     `MP_CLIENT_ID`, `MP_CLIENT_SECRET` y `MP_OAUTH_REDIRECT_URI` (`https://api.charitybox.com/api/mercadopago/oauth/callback`).
     Aparece el botón "Conectar con MercadoPago".
   - Sin OAuth: la institución pega su Access Token de producción (se verifica y se guarda cifrado).
2. **Webhooks**: las preferencias usan `notification_url` = `MP_WEBHOOK_BASE_URL/api/webhooks/mercadopago/...`.
   Configurá `MP_WEBHOOK_SECRET` para validar la firma `x-signature`. El backend nunca confía en el
   cuerpo de la notificación: consulta el pago a la API y verifica referencia y monto.
3. **Dominios pagos**: `MP_PLATFORM_ACCESS_TOKEN` es la cuenta de Malka Digital que cobra
   `CHARITYBOX_CUSTOM_DOMAIN_PRICE` cada `CHARITYBOX_CUSTOM_DOMAIN_MONTHS` meses.

## Producción

- DNS: `charitybox.com`, `*.charitybox.com`, `api.charitybox.com` y `domains.charitybox.com` → servidor.
- Web server: ver `deploy/Caddyfile` (wildcard por DNS-01 + TLS on-demand validado contra
  `/api/internal/domain-check`, así solo se emiten certificados para instituciones activas).
- Backend: `APP_ENV=production`, `APP_DEBUG=false`, `LOG_LEVEL=warning`, base MySQL/PostgreSQL,
  y el scheduler (`php artisan schedule:run` cada minuto): vence dominios impagos, renueva tokens
  OAuth de MercadoPago y limpia tokens expirados.
- Frontend: `npm run build` → servir `frontend/dist` con fallback a `index.html`.

### Si no conseguís charitybox.com

El dominio es configuración, no código: cambiá `CHARITYBOX_BASE_DOMAIN` (backend) y
`VITE_BASE_DOMAIN` (frontend) por el dominio que compres y todo (subdominios, links, CNAME) se adapta.

## App móvil

El frontend ya es PWA (se instala desde el navegador). Para publicar en tiendas con Capacitor:

```bash
cd frontend
npm install @capacitor/android @capacitor/ios
npx cap add android   # y/o: npx cap add ios
npm run cap:sync
npx cap open android
```

La app abre en modo plataforma (landing + panel), ideal para que las instituciones sigan sus
donaciones desde el celular. Configurá `VITE_API_URL` con la URL pública de la API antes del build.

## Comandos útiles

```bash
php artisan charitybox:make-superadmin vos@malkadigital.com.ar
php artisan seguridad:revisar-accesos
php artisan charitybox:expire-domains
```
