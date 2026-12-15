<?php

return [
    'api_url' => env('MP_API_URL', 'https://api.mercadopago.com'),
    'auth_url' => env('MP_AUTH_URL', 'https://auth.mercadopago.com.ar/authorization'),

    // App de MercadoPago de la plataforma (para "Conectar con MercadoPago" vía OAuth)
    'client_id' => env('MP_CLIENT_ID'),
    'client_secret' => env('MP_CLIENT_SECRET'),
    'oauth_redirect_uri' => env('MP_OAUTH_REDIRECT_URI'),

    // Cuenta de la plataforma (Malka Digital) que cobra los dominios personalizados
    'platform_access_token' => env('MP_PLATFORM_ACCESS_TOKEN'),

    // Clave secreta para validar la firma x-signature de las notificaciones
    'webhook_secret' => env('MP_WEBHOOK_SECRET'),

    // URL pública del backend para notification_url
    'webhook_base_url' => env('MP_WEBHOOK_BASE_URL', env('APP_URL')),
];
