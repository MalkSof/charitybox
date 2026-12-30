# Matriz de permisos

Los permisos se definen en `ROLES` de `worker/src/env.ts`. Cada ruta del panel consulta un permiso
con `orgFor(c, slug, 'alcancias.editar')` (`worker/src/lib/auth.ts`), nunca un rol: si el usuario no es
miembro de la institución responde 404 (no revela que existe) y si le falta el permiso, 403.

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
| mercadopago.gestionar | ✔ | — | — | Credenciales de cobro de MercadoPago y Stripe (privilegiado) |
| equipo.gestionar | ✔ | — | — | Alta/baja de usuarios (privilegiado) |
| dominio.gestionar | ✔ | — | — | Implica un pago a la plataforma |

**Superadmin de plataforma** (`users.is_superadmin`): ve todas las instituciones y puede
suspenderlas. Se otorga solo por consola, con acceso a la cuenta de Cloudflare:

```bash
npx wrangler d1 execute DB --remote --command "UPDATE users SET is_superadmin = 1 WHERE email = 'vos@malkadigital.com.ar'"
```

Revisión periódica de accesos (trimestral): listar superadmins y dueños, y dar de baja a quien ya no corresponda.

```bash
npx wrangler d1 execute DB --remote --command "SELECT email, last_login_at FROM users WHERE is_superadmin = 1"
npx wrangler d1 execute DB --remote --command "SELECT o.slug, u.email, ou.role, u.last_login_at FROM organization_user ou JOIN users u ON u.id = ou.user_id JOIN organizations o ON o.id = ou.organization_id ORDER BY o.slug"
```
