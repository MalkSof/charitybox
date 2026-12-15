<?php

namespace App\Http\Controllers\Api\Panel;

use App\Http\Controllers\Controller;
use App\Http\Requests\CustomDomainRequest;
use App\Models\Organization;
use App\Models\PlatformPayment;
use App\Services\Audit;
use App\Services\DnsChecker;
use App\Services\MercadoPago;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use RuntimeException;

/**
 * Dominio personalizado: el único servicio pago de la plataforma.
 * Flujo: pedir dominio -> pagar (MercadoPago de la plataforma) -> apuntar CNAME -> verificar.
 */
class CustomDomainController extends Controller
{
    public function show(Organization $organization): JsonResponse
    {
        Gate::authorize('org', [$organization, 'dominio.gestionar']);

        return response()->json($this->state($organization));
    }

    public function store(CustomDomainRequest $request, Organization $organization): JsonResponse
    {
        $data = $request->validated();
        $before = $organization->only('custom_domain', 'custom_domain_status');

        if ($organization->custom_domain !== $data['domain']) {
            $organization->forceFill([
                'custom_domain' => $data['domain'],
                'custom_domain_verified_at' => null,
                'custom_domain_status' => $organization->custom_domain_paid_until?->isFuture()
                    ? Organization::DOMAIN_PENDING_DNS
                    : Organization::DOMAIN_PENDING_PAYMENT,
            ])->save();
            Audit::log('custom_domain.requested', $organization, $before, $organization->only('custom_domain', 'custom_domain_status'), $organization->id);
        }

        return response()->json($this->state($organization));
    }

    public function checkout(Request $request, Organization $organization): JsonResponse
    {
        Gate::authorize('org', [$organization, 'dominio.gestionar']);
        abort_unless($organization->custom_domain, 422, 'Primero indicá el dominio.');
        $cfg = config('charitybox.custom_domain');

        $payment = new PlatformPayment([
            'concept' => PlatformPayment::CONCEPT_CUSTOM_DOMAIN,
            'amount' => $cfg['price'],
            'currency' => $cfg['currency'],
            'period_months' => $cfg['period_months'],
        ]);
        $payment->organization()->associate($organization);
        $payment->save();

        $front = rtrim(config('charitybox.frontend_url'), '/');
        try {
            $pref = MercadoPago::forPlatform()->createPreference([
                'title' => "Dominio personalizado {$organization->custom_domain} ({$cfg['period_months']} meses) - CharityBox",
                'amount' => $payment->amount,
                'currency' => $payment->currency,
                'external_reference' => $payment->uuid,
                'notification_url' => rtrim(config('mercadopago.webhook_base_url'), '/').'/api/webhooks/mercadopago/platform',
                'back_url' => $front."/panel/{$organization->slug}/dominio",
                'payer_email' => $request->user()->email,
                'idempotency_key' => $payment->uuid,
            ]);
        } catch (RuntimeException $e) {
            $payment->forceFill(['status' => 'cancelled'])->save();
            abort(502, 'No se pudo iniciar el pago. Probá de nuevo en unos minutos.');
        }

        $payment->forceFill(['mp_preference_id' => $pref['id']])->save();
        Audit::log('custom_domain.checkout', $organization, after: ['payment' => $payment->uuid], organizationId: $organization->id);

        return response()->json(['checkout_url' => $pref['init_point']]);
    }

    public function verify(Organization $organization, DnsChecker $dns): JsonResponse
    {
        Gate::authorize('org', [$organization, 'dominio.gestionar']);
        abort_unless($organization->custom_domain, 422, 'Primero indicá el dominio.');

        if ($dns->pointsTo($organization->custom_domain, config('charitybox.custom_domain.cname_target'))) {
            $organization->forceFill([
                'custom_domain_verified_at' => now(),
                'custom_domain_status' => $organization->custom_domain_paid_until?->isFuture()
                    ? Organization::DOMAIN_ACTIVE
                    : Organization::DOMAIN_PENDING_PAYMENT,
            ])->save();
            Audit::log('custom_domain.verified', $organization, after: ['domain' => $organization->custom_domain], organizationId: $organization->id);
        }

        return response()->json($this->state($organization->fresh()));
    }

    public function destroy(Organization $organization): JsonResponse
    {
        Gate::authorize('org', [$organization, 'dominio.gestionar']);
        $before = $organization->only('custom_domain', 'custom_domain_status');
        $organization->forceFill([
            'custom_domain' => null,
            'custom_domain_status' => Organization::DOMAIN_NONE,
            'custom_domain_verified_at' => null,
        ])->save();
        Audit::log('custom_domain.removed', $organization, $before, organizationId: $organization->id);

        return response()->json($this->state($organization));
    }

    private function state(Organization $o): array
    {
        $cfg = config('charitybox.custom_domain');

        return [
            'domain' => $o->custom_domain,
            'status' => $o->custom_domain_status,
            'paid_until' => $o->custom_domain_paid_until?->toIso8601String(),
            'verified' => (bool) $o->custom_domain_verified_at,
            'live' => $o->customDomainIsLive(),
            'cname_target' => $cfg['cname_target'],
            'price' => $cfg['price'],
            'currency' => $cfg['currency'],
            'period_months' => $cfg['period_months'],
            'subdomain' => $o->subdomainHost(),
        ];
    }
}
