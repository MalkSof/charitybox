<?php

namespace App\Http\Controllers\Api\Panel;

use App\Http\Controllers\Api\MercadoPagoOAuthController;
use App\Http\Controllers\Controller;
use App\Http\Requests\MercadoPagoTokenRequest;
use App\Models\Organization;
use App\Services\Audit;
use App\Services\MercadoPago;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Http;

class MercadoPagoController extends Controller
{
    public function show(Organization $organization): JsonResponse
    {
        Gate::authorize('org', [$organization, 'mercadopago.gestionar']);

        return response()->json([
            'connected' => $organization->hasMercadoPago(),
            'connected_at' => $organization->mp_connected_at?->toIso8601String(),
            'method' => $organization->mp_refresh_token ? 'oauth' : ($organization->hasMercadoPago() ? 'manual' : null),
            'token_hint' => $organization->hasMercadoPago() ? '••••'.substr($organization->mp_access_token, -4) : null,
            'oauth_available' => filled(config('mercadopago.client_id')),
        ]);
    }

    public function connectUrl(Request $request, Organization $organization): JsonResponse
    {
        Gate::authorize('org', [$organization, 'mercadopago.gestionar']);
        abort_if(blank(config('mercadopago.client_id')), 422, 'La conexión automática no está configurada. Cargá el Access Token a mano.');

        return response()->json(['url' => MercadoPago::authorizationUrl(MercadoPagoOAuthController::makeState($organization, $request->user()))]);
    }

    public function storeToken(MercadoPagoTokenRequest $request, Organization $organization): JsonResponse
    {
        $data = $request->validated();

        // Verificamos que el token funcione antes de guardarlo.
        $check = Http::baseUrl(config('mercadopago.api_url'))->withToken($data['access_token'])->acceptJson()->timeout(10)->get('/users/me');
        abort_unless($check->successful(), 422, 'MercadoPago no aceptó ese Access Token.');

        MercadoPago::storeCredentials($organization, [
            'access_token' => $data['access_token'],
            'public_key' => $data['public_key'] ?? null,
            'user_id' => $check->json('id'),
        ]);
        Audit::log('mercadopago.connected', $organization, after: ['method' => 'manual'], organizationId: $organization->id);

        return response()->json(['ok' => true]);
    }

    public function destroy(Organization $organization): JsonResponse
    {
        Gate::authorize('org', [$organization, 'mercadopago.gestionar']);
        $organization->forceFill([
            'mp_access_token' => null, 'mp_refresh_token' => null, 'mp_public_key' => null,
            'mp_user_id' => null, 'mp_token_expires_at' => null, 'mp_connected_at' => null,
        ])->save();
        Audit::log('mercadopago.disconnected', $organization, organizationId: $organization->id);

        return response()->json(['ok' => true]);
    }
}
