# Matriz de permisos

Los permisos se definen en `backend/config/roles.php`. El código consulta permisos
(`$user->canIn($org, 'alcancias.editar')` / `Gate::authorize('org', [$org, '...'])`), nunca roles.

| Permiso | Dueño | Administrador | Solo consulta | Justificación |
|---|---|---|---|---|
| dashboard.ver | ✔ | ✔ | ✔ | Ver totales de la institución |
| alcancias.ver | ✔ | ✔ | ✔ | |
| alcancias.crear | ✔ | ✔ | — | Gestión diaria de campañas |
| alcancias.editar | ✔ | ✔ | — | |
| alcancias.eliminar | ✔ | ✔ | — | Soft delete; las donaciones se conservan |
| donaciones.ver | ✔ | ✔ | ✔ | Emails enmascarados en el listado |
| donaciones.exportar | ✔ | ✔ | — | Exporta datos personales; queda auditado |
| institucion.editar | ✔ | ✔ | — | Nombre, colores, logo |
| mercadopago.gestionar | ✔ | — | — | Credenciales de cobro (privilegiado) |
| equipo.gestionar | ✔ | — | — | Alta/baja de usuarios (privilegiado) |
| dominio.gestionar | ✔ | — | — | Implica un pago a la plataforma |

**Superadmin de plataforma** (`users.is_superadmin`): ve todas las instituciones y puede
suspenderlas. Se otorga solo por consola: `php artisan charitybox:make-superadmin email@...`.

Revisión periódica: `php artisan seguridad:revisar-accesos`.
