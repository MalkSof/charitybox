# Clasificación de datos

| Dato | Modelo | Clasificación | Protección |
|---|---|---|---|
| Access/refresh token de MercadoPago | Organization | Sensible | Cast `encrypted`, `$hidden`, nunca se devuelve a la UI (solo `••••1234`), redactado en auditoría |
| Email y nombre del donante | Donation | Confidencial | Enmascarado en listados, export solo con permiso y auditado, nunca en la página pública |
| Mensaje del donante | Donation | Público si no es anónimo | Se oculta si la donación es anónima |
| Email y contraseña de usuarios | User | Confidencial | bcrypt, `$hidden`, rate limit en login |
| Datos de tarjeta / cuenta bancaria | — | — | **Nunca pasan por CharityBox**: los procesa MercadoPago (Checkout Pro) |
| Nombre, logo, colores, alcancías | Organization / Campaign | Público | — |
| Log de auditoría | AuditLog | Interno | Append-only (el modelo bloquea update/delete) |

Retención: las instituciones y alcancías usan soft delete. Las donaciones no se borran
(registro contable). El log de auditoría se conserva al menos 1 año.
