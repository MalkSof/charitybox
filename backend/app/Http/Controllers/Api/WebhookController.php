<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Donation;
use App\Models\Organization;
use App\Models\PlatformPayment;
use App\Services\Audit;
use App\Services\MercadoPago;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * Notificaciones de MercadoPago. Nunca se confía en el cuerpo recibido:
 * se toma solo el id del pago y se lo consulta a la API con el token correspondiente.
 */
class WebhookController extends Controller
{
    public function donations(Request $request, string $orgUuid): Response
    {
        $org = Organization::where('uuid', $orgUuid)->first();
        $paymentId = $this->paymentId($request);

        if (! $org || ! $paymentId || ! $org->hasMercadoPago()) {
            return response()->noContent(200);
        }
        if (! MercadoPago::validSignature($request->header('x-signature'), $request->header('x-request-id'), $paymentId)) {
            return response()->noContent(401);
        }

        $payment = MercadoPago::forOrganization($org)->getPayment($paymentId);
        if (! $payment || empty($payment['external_reference'])) {
            return response()->noContent(200);
        }

        DB::transaction(function () use ($org, $payment) {
            $donation = $org->donations()->where('uuid', $payment['external_reference'])->lockForUpdate()->first();
            if (! $donation) {
                return;
            }
            // El monto cobrado tiene que coincidir con el de la donación.
            if (round((float) ($payment['transaction_amount'] ?? 0), 2) !== round((float) $donation->amount, 2)) {
                Audit::log('donation.amount_mismatch', $donation, after: ['mp_payment_id' => (string) $payment['id']], organizationId: $org->id);

                return;
            }

            $status = in_array($payment['status'] ?? null, Donation::STATUSES, true) ? $payment['status'] : 'pending';
            $before = $donation->only('status', 'mp_payment_id');

            $donation->forceFill([
                'status' => $status,
                'mp_payment_id' => (string) $payment['id'],
                'paid_at' => $status === 'approved' ? ($donation->paid_at ?? now()) : $donation->paid_at,
            ])->save();

            if ($before['status'] !== $status) {
                Audit::log('donation.status_changed', $donation, $before, $donation->only('status', 'mp_payment_id'), $org->id);
            }
        });

        return response()->noContent(200);
    }

    public function platform(Request $request): Response
    {
        $paymentId = $this->paymentId($request);
        if (! $paymentId || blank(config('mercadopago.platform_access_token'))) {
            return response()->noContent(200);
        }
        if (! MercadoPago::validSignature($request->header('x-signature'), $request->header('x-request-id'), $paymentId)) {
            return response()->noContent(401);
        }

        $payment = MercadoPago::forPlatform()->getPayment($paymentId);
        if (! $payment || empty($payment['external_reference'])) {
            return response()->noContent(200);
        }

        DB::transaction(function () use ($payment) {
            $pp = PlatformPayment::where('uuid', $payment['external_reference'])->lockForUpdate()->first();
            if (! $pp || $pp->status === 'approved') {
                return;
            }
            if (round((float) ($payment['transaction_amount'] ?? 0), 2) !== round((float) $pp->amount, 2)) {
                return;
            }

            $pp->forceFill(['status' => $payment['status'] ?? 'pending', 'mp_payment_id' => (string) $payment['id']])->save();

            if ($pp->status === 'approved') {
                $pp->forceFill(['paid_at' => now()])->save();
                $org = $pp->organization()->lockForUpdate()->first();
                $from = $org->custom_domain_paid_until?->isFuture() ? $org->custom_domain_paid_until : now();
                $org->forceFill([
                    'custom_domain_paid_until' => $from->copy()->addMonths($pp->period_months),
                    'custom_domain_status' => $org->custom_domain_verified_at ? Organization::DOMAIN_ACTIVE : Organization::DOMAIN_PENDING_DNS,
                ])->save();
                Audit::log('custom_domain.paid', $org, after: ['paid_until' => $org->custom_domain_paid_until->toDateString()], organizationId: $org->id);
            }
        });

        return response()->noContent(200);
    }

    private function paymentId(Request $request): ?string
    {
        $type = $request->input('type') ?? $request->query('type') ?? $request->query('topic');
        if ($type !== null && $type !== 'payment') {
            return null;
        }
        $id = $request->input('data.id') ?? $request->query('data_id') ?? $request->query('id');

        return is_scalar($id) && ctype_digit((string) $id) ? (string) $id : null;
    }
}
