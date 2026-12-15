<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreDonationRequest;
use App\Models\Donation;
use App\Models\Organization;
use App\Services\MercadoPago;
use Illuminate\Http\JsonResponse;
use RuntimeException;

class DonationController extends Controller
{
    public function store(StoreDonationRequest $request, string $slug): JsonResponse
    {
        $org = Organization::where('slug', $slug)->where('is_active', true)->firstOrFail();
        abort_unless($org->hasMercadoPago(), 422, 'Esta institución todavía no recibe donaciones online.');

        $data = $request->validated();
        $campaign = null;
        if (! empty($data['campaign_id'])) {
            // Scoping: la alcancía tiene que ser de esta institución y estar abierta.
            $campaign = $org->campaigns()->whereKey($data['campaign_id'])->first();
            abort_unless($campaign && $campaign->isOpen(), 422, 'La alcancía no está disponible.');
        }

        $donation = new Donation([
            'amount' => round((float) $data['amount'], 2),
            'currency' => 'ARS',
            'donor_name' => $data['donor_name'] ?? null,
            'donor_email' => isset($data['donor_email']) ? strtolower($data['donor_email']) : null,
            'message' => $data['message'] ?? null,
            'is_anonymous' => $data['is_anonymous'] ?? false,
        ]);
        $donation->organization()->associate($org);
        $donation->campaign()->associate($campaign);
        $donation->save();

        $backUrl = $this->safeReturnUrl($data['return_url'] ?? null, $org)
            .'?'.http_build_query(['donacion' => $donation->uuid]);

        try {
            $pref = MercadoPago::forOrganization($org)->createPreference([
                'title' => ($campaign?->title ?? 'Donación').' - '.$org->name,
                'amount' => $donation->amount,
                'currency' => $donation->currency,
                'external_reference' => $donation->uuid,
                'notification_url' => rtrim(config('mercadopago.webhook_base_url'), '/').'/api/webhooks/mercadopago/donations/'.$org->uuid,
                'back_url' => $backUrl,
                'payer_email' => $donation->donor_email,
                'payer_name' => $donation->donor_name,
                'idempotency_key' => $donation->uuid,
            ]);
        } catch (RuntimeException $e) {
            $donation->forceFill(['status' => 'cancelled'])->save();
            abort(502, $e->getMessage());
        }

        $donation->forceFill(['mp_preference_id' => $pref['id']])->save();

        return response()->json([
            'donation' => $donation->uuid,
            'checkout_url' => $pref['init_point'],
        ], 201);
    }

    public function show(string $uuid): JsonResponse
    {
        $donation = Donation::where('uuid', $uuid)->with('organization:id,name,slug,thank_you_message')->firstOrFail();

        return response()->json([
            'status' => $donation->status,
            'amount' => $donation->amount,
            'organization' => $donation->organization->name,
            'thank_you_message' => $donation->organization->thank_you_message,
        ]);
    }

    /** Solo se permite volver al subdominio / dominio de la institución o al frontend principal (evita open redirect). */
    private function safeReturnUrl(?string $url, Organization $org): string
    {
        $default = $org->publicUrl().'/gracias';
        if (! $url) {
            return $default;
        }

        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $allowed = array_filter([
            $org->subdomainHost(),
            $org->customDomainIsLive() ? $org->custom_domain : null,
            parse_url(config('charitybox.frontend_url'), PHP_URL_HOST),
            app()->environment('local', 'testing') ? 'localhost' : null,
        ]);

        return in_array($host, $allowed, true) ? strtok($url, '?') : $default;
    }
}
