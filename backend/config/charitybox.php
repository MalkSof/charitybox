<?php

return [
    // Dominio base: cada institución queda en {slug}.{base_domain}
    'base_domain' => env('CHARITYBOX_BASE_DOMAIN', 'charitybox.com'),

    // URL pública del frontend (SPA) en el dominio principal
    'frontend_url' => env('CHARITYBOX_FRONTEND_URL', 'http://localhost:5173'),

    // Esquema usado al armar las URLs de subdominio
    'scheme' => env('CHARITYBOX_SCHEME', 'https'),

    // Subdominios que no pueden usar las instituciones
    'reserved_slugs' => [
        'www', 'api', 'app', 'admin', 'panel', 'mail', 'smtp', 'ftp', 'static', 'cdn',
        'assets', 'blog', 'help', 'ayuda', 'soporte', 'support', 'status', 'docs',
        'malka', 'malkadigital', 'charitybox', 'login', 'registro', 'dev', 'staging',
    ],

    // Publicidad de la plataforma que se muestra en todas las alcancías
    'ads' => [
        'enabled' => env('CHARITYBOX_ADS_ENABLED', true),
        'brand' => 'Malka Digital',
        'headline' => env('CHARITYBOX_AD_HEADLINE', '¿Necesitás una web, una app o automatizar tu negocio?'),
        'cta' => env('CHARITYBOX_AD_CTA', 'Hablá con Malka Digital'),
        'url' => env('CHARITYBOX_AD_URL', 'https://malkadigital.com.ar'),
    ],

    // Servicio pago: dominio personalizado
    'custom_domain' => [
        'price' => (float) env('CHARITYBOX_CUSTOM_DOMAIN_PRICE', 60000),
        'currency' => env('CHARITYBOX_CURRENCY', 'ARS'),
        'period_months' => (int) env('CHARITYBOX_CUSTOM_DOMAIN_MONTHS', 12),
        // Destino del CNAME que tiene que configurar la institución
        'cname_target' => env('CHARITYBOX_CNAME_TARGET', 'domains.charitybox.com'),
    ],

    'donations' => [
        'min_amount' => (float) env('CHARITYBOX_MIN_DONATION', 100),
        'max_amount' => (float) env('CHARITYBOX_MAX_DONATION', 10000000),
        'default_suggested' => [1000, 2500, 5000, 10000],
    ],
];
