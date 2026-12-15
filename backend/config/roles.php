<?php

// Roles dentro de una institución -> permisos efectivos.
// El código consulta permisos, nunca roles. Ver docs/seguridad/matriz-permisos.md
return [
    'owner' => [
        'dashboard.ver', 'alcancias.ver', 'alcancias.crear', 'alcancias.editar', 'alcancias.eliminar',
        'donaciones.ver', 'donaciones.exportar', 'institucion.editar', 'mercadopago.gestionar',
        'equipo.gestionar', 'dominio.gestionar',
    ],
    'admin' => [
        'dashboard.ver', 'alcancias.ver', 'alcancias.crear', 'alcancias.editar', 'alcancias.eliminar',
        'donaciones.ver', 'donaciones.exportar', 'institucion.editar',
    ],
    'viewer' => [
        'dashboard.ver', 'alcancias.ver', 'donaciones.ver',
    ],
];
