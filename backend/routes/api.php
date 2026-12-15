<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DomainCheckController;
use App\Http\Controllers\Api\MercadoPagoOAuthController;
use App\Http\Controllers\Api\MetaController;
use App\Http\Controllers\Api\Panel;
use App\Http\Controllers\Api\Public\DonationController as PublicDonationController;
use App\Http\Controllers\Api\Public\PublicOrganizationController;
use App\Http\Controllers\Api\WebhookController;
use Illuminate\Support\Facades\Route;

// --- Público ---
Route::get('/config', [MetaController::class, 'config']);
Route::get('/slug-availability', [MetaController::class, 'slugAvailability'])->middleware('throttle:30,1');

Route::prefix('public')->middleware('throttle:public')->group(function () {
    Route::get('/resolve', [PublicOrganizationController::class, 'resolve']);
    Route::get('/organizations/{slug}', [PublicOrganizationController::class, 'show']);
    Route::post('/organizations/{slug}/donations', [PublicDonationController::class, 'store'])->middleware('throttle:donations');
    Route::get('/donations/{uuid}', [PublicDonationController::class, 'show'])->whereUuid('uuid');
});

Route::post('/webhooks/mercadopago/donations/{orgUuid}', [WebhookController::class, 'donations'])->whereUuid('orgUuid')->middleware('throttle:webhooks');
Route::post('/webhooks/mercadopago/platform', [WebhookController::class, 'platform'])->middleware('throttle:webhooks');
Route::get('/mercadopago/oauth/callback', [MercadoPagoOAuthController::class, 'callback'])->name('mercadopago.oauth.callback');
Route::get('/internal/domain-check', DomainCheckController::class)->middleware('throttle:120,1');

// --- Autenticación ---
Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:auth');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:auth');
});

// --- Panel (requiere token) ---
Route::middleware(['auth:sanctum', 'ability:panel'])->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);

    Route::prefix('organizations/{organization}')->scopeBindings()->group(function () {
        Route::get('/dashboard', Panel\DashboardController::class);
        Route::put('/', [Panel\OrganizationController::class, 'update']);
        Route::post('/logo', [Panel\OrganizationController::class, 'uploadLogo']);

        Route::get('/campaigns', [Panel\CampaignController::class, 'index']);
        Route::post('/campaigns', [Panel\CampaignController::class, 'store']);
        Route::put('/campaigns/{campaign}', [Panel\CampaignController::class, 'update']);
        Route::delete('/campaigns/{campaign}', [Panel\CampaignController::class, 'destroy']);

        Route::get('/donations', [Panel\DonationController::class, 'index'])->name('donations.index');
        Route::get('/donations/export', [Panel\DonationController::class, 'export'])->name('donations.export');

        Route::get('/mercadopago', [Panel\MercadoPagoController::class, 'show']);
        Route::post('/mercadopago/connect-url', [Panel\MercadoPagoController::class, 'connectUrl']);
        Route::post('/mercadopago/token', [Panel\MercadoPagoController::class, 'storeToken']);
        Route::delete('/mercadopago', [Panel\MercadoPagoController::class, 'destroy']);

        Route::get('/members', [Panel\MemberController::class, 'index']);
        Route::post('/members', [Panel\MemberController::class, 'store']);
        Route::delete('/members/{user}', [Panel\MemberController::class, 'destroy'])->withoutScopedBindings();

        Route::get('/custom-domain', [Panel\CustomDomainController::class, 'show']);
        Route::put('/custom-domain', [Panel\CustomDomainController::class, 'store']);
        Route::post('/custom-domain/checkout', [Panel\CustomDomainController::class, 'checkout']);
        Route::post('/custom-domain/verify', [Panel\CustomDomainController::class, 'verify']);
        Route::delete('/custom-domain', [Panel\CustomDomainController::class, 'destroy']);
    });

    Route::prefix('admin')->group(function () {
        Route::get('/organizations', [AdminController::class, 'organizations']);
        Route::post('/organizations/{organization}/toggle', [AdminController::class, 'toggle']);
    });
});
