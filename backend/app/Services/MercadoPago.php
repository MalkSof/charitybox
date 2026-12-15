<?php

namespace App\Services;

use App\Models\Organization;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Cliente mínimo de la API de MercadoPago (Checkout Pro + OAuth).
 */
class MercadoPago
{
    public function __construct(private readonly ?string $accessToken) {}

    public static function forOrganization(Organization $organization): self
    {
        if (! $organization->hasMercadoPago()) {
            throw new RuntimeException('La institución no tiene MercadoPago conectado.');
        }

        return new self($organization->mp_access_token);
    }

    public static function forPlatform(): self
    {
        $token = config('mercadopago.platform_access_token');
        if (blank($token)) {
            throw new RuntimeException('Falta MP_PLATFORM_ACCESS_TOKEN.');
        }

        return new self($token);
    }

    private function http(): PendingRequest
    {
        return Http::baseUrl(config('mercadopago.api_url'))
            ->withToken($this->accessToken)
            ->acceptJson()
            ->timeout(15)
            ->retry(2, 300, throw: false);
    }

    /**
     * Crea una preferencia de Checkout Pro y devuelve ['id' => ..., 'init_point' => ...].
     *
     * @param  array{title:string, amount:float|string, currency:string, external_reference:string, notification_url:string, back_url:string, payer_email?:?string, payer_name?:?string, idempotency_key:string}  $data
     */
    public function createPreference(array $data): array
    {
        $payload = [
            'items' => [[
                'title' => mb_substr($data['title'], 0, 250),
                'quantity' => 1,
                'unit_price' => (float) $data['amount'],
                'currency_id' => $data['currency'],
            ]],
            'external_reference' => $data['external_reference'],
            'notification_url' => $data['notification_url'],
            'back_urls' => [
                'success' => $data['back_url'],
                'pending' => $data['back_url'],
                'failure' => $data['back_url'],
            ],
            'auto_return' => 'approved',
            'statement_descriptor' => 'CHARITYBOX',
        ];

        if (! empty($data['payer_email'])) {
            $payload['payer'] = array_filter([
                'email' => $data['payer_email'],
                'name' => $data['payer_name'] ?? null,
            ]);
        }

        $response = $this->http()
            ->withHeaders(['X-Idempotency-Key' => $data['idempotency_key']])
            ->post('/checkout/preferences', $payload);

        if (! $response->successful()) {
            report(new RuntimeException('MercadoPago preference error: HTTP '.$response->status()));
            throw new RuntimeException('No se pudo iniciar el pago con MercadoPago.');
        }

        return [
            'id' => $response->json('id'),
            'init_point' => $response->json('init_point'),
        ];
    }

    /** Consulta un pago. Siempre se confía en esta respuesta, nunca en el cuerpo del webhook. */
    public function getPayment(string $paymentId): ?array
    {
        if (! ctype_digit($paymentId)) {
            return null;
        }

        $response = $this->http()->get("/v1/payments/{$paymentId}");

        return $response->successful() ? $response->json() : null;
    }

    public static function authorizationUrl(string $state): string
    {
        return config('mercadopago.auth_url').'?'.http_build_query([
            'client_id' => config('mercadopago.client_id'),
            'response_type' => 'code',
            'platform_id' => 'mp',
            'state' => $state,
            'redirect_uri' => config('mercadopago.oauth_redirect_uri'),
        ]);
    }

    /** Intercambia el code de OAuth por credenciales del vendedor. */
    public static function exchangeCode(string $code): array
    {
        $response = Http::baseUrl(config('mercadopago.api_url'))
            ->acceptJson()
            ->asForm()
            ->timeout(15)
            ->post('/oauth/token', [
                'client_id' => config('mercadopago.client_id'),
                'client_secret' => config('mercadopago.client_secret'),
                'grant_type' => 'authorization_code',
                'code' => $code,
                'redirect_uri' => config('mercadopago.oauth_redirect_uri'),
            ]);

        if (! $response->successful() || ! $response->json('access_token')) {
            throw new RuntimeException('MercadoPago rechazó la conexión.');
        }

        return $response->json();
    }

    public static function refresh(Organization $organization): void
    {
        if (blank($organization->mp_refresh_token)) {
            return;
        }

        $response = Http::baseUrl(config('mercadopago.api_url'))
            ->acceptJson()
            ->asForm()
            ->timeout(15)
            ->post('/oauth/token', [
                'client_id' => config('mercadopago.client_id'),
                'client_secret' => config('mercadopago.client_secret'),
                'grant_type' => 'refresh_token',
                'refresh_token' => $organization->mp_refresh_token,
            ]);

        if ($response->successful() && $response->json('access_token')) {
            self::storeCredentials($organization, $response->json());
        }
    }

    public static function storeCredentials(Organization $organization, array $credentials): void
    {
        $organization->forceFill([
            'mp_access_token' => $credentials['access_token'],
            'mp_refresh_token' => $credentials['refresh_token'] ?? null,
            'mp_public_key' => $credentials['public_key'] ?? null,
            'mp_user_id' => isset($credentials['user_id']) ? (string) $credentials['user_id'] : null,
            'mp_token_expires_at' => isset($credentials['expires_in']) ? now()->addSeconds((int) $credentials['expires_in']) : null,
            'mp_connected_at' => now(),
        ])->save();
    }

    /**
     * Valida el header x-signature de una notificación de MercadoPago.
     * Si no hay secreto configurado devuelve true (igual se re-consulta el pago a la API).
     */
    public static function validSignature(?string $signature, ?string $requestId, string $dataId): bool
    {
        $secret = config('mercadopago.webhook_secret');
        if (blank($secret)) {
            return true;
        }
        if (! $signature) {
            return false;
        }

        $parts = [];
        foreach (explode(',', $signature) as $chunk) {
            [$k, $v] = array_pad(explode('=', trim($chunk), 2), 2, null);
            $parts[$k] = $v;
        }
        if (empty($parts['ts']) || empty($parts['v1'])) {
            return false;
        }

        $id = ctype_alnum($dataId) ? strtolower($dataId) : $dataId;
        $manifest = "id:{$id};";
        if ($requestId) {
            $manifest .= "request-id:{$requestId};";
        }
        $manifest .= "ts:{$parts['ts']};";

        return hash_equals(hash_hmac('sha256', $manifest, $secret), $parts['v1']);
    }
}
