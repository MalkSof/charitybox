# Clasificación de datos

| Dato | Tabla | Clasificación | Protección |
|---|---|---|---|
| Access/refresh token de MercadoPago | organizations | Sensible | Cifrado AES-256-GCM (`ENCRYPTION_KEY`, secret de Cloudflare), nunca se devuelve a la UI (solo el id de cuenta `••••1234`), redactado en auditoría |
| Clave restringida y secreto de webhook de Stripe | organizations | Sensible | Cifrado AES-256-GCM, nunca se devuelven a la UI, redactados en auditoría. Solo se aceptan claves `rk_` con permisos limitados |
| Email y nombre del donante | donations | Confidencial | Enmascarado en listados, export solo con permiso y auditado, nunca en la página pública |
| Mensaje del donante | donations | Público si no es anónimo | Se oculta si la donación es anónima |
| Email y contraseña de usuarios | users | Confidencial | PBKDF2-SHA256 (100.000 iteraciones, salt), rate limit en login, chequeo de contraseñas filtradas (HIBP) |
| Tokens de sesión del panel | api_tokens | Sensible | Solo se guarda el SHA-256; vencen a los 30 días |
| Secretos de la plataforma (MP, Cloudflare, cifrado) | — | Sensible | `wrangler secret put`, nunca en el repositorio ni en `wrangler.jsonc` |
| Datos de tarjeta / cuenta bancaria | — | — | **Nunca pasan por CharityBox**: los procesan MercadoPago (Checkout Pro) y Stripe (Checkout) |
| Nombre, logo, colores, alcancías | organizations / campaigns / logos (D1 o R2) | Público | Logos validados por contenido (PNG/JPG/WebP, ≤ 1 MB) |
| Log de auditoría | audit_logs | Interno | Append-only: triggers de la base rechazan UPDATE y DELETE |

Retención: las instituciones y alcancías usan soft delete (`deleted_at`). Las donaciones no se borran
(registro contable). El log de auditoría se conserva al menos 1 año.
