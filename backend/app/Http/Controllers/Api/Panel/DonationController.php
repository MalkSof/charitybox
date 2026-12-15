<?php

namespace App\Http\Controllers\Api\Panel;

use App\Http\Controllers\Controller;
use App\Http\Requests\DonationIndexRequest;
use App\Models\Donation;
use App\Models\Organization;
use App\Services\Audit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DonationController extends Controller
{
    public function index(DonationIndexRequest $request, Organization $organization): JsonResponse
    {
        $page = $this->query($request, $organization)->with('campaign:id,title')->paginate(25);

        return response()->json([
            'data' => collect($page->items())->map(fn (Donation $d) => self::present($d)),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }

    public function export(DonationIndexRequest $request, Organization $organization): StreamedResponse
    {
        $user = $request->user();
        Audit::log('donations.exported', $organization, after: $request->validated(), organizationId: $organization->id);
        $query = $this->query($request, $organization)->with('campaign:id,title');

        return response()->streamDownload(function () use ($query, $user) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['# Exportado por '.$user->email.' el '.now()->format('Y-m-d H:i')]);
            fputcsv($out, ['Fecha', 'Alcancía', 'Donante', 'Email', 'Monto', 'Moneda', 'Estado', 'Mensaje', 'ID pago MP']);
            $query->chunk(500, function ($rows) use ($out) {
                foreach ($rows as $d) {
                    fputcsv($out, array_map([self::class, 'csvSafe'], [
                        ($d->paid_at ?? $d->created_at)->format('Y-m-d H:i'),
                        $d->campaign?->title,
                        $d->is_anonymous ? 'Anónimo ('.$d->donor_name.')' : $d->donor_name,
                        $d->donor_email,
                        $d->amount,
                        $d->currency,
                        $d->status,
                        $d->message,
                        $d->mp_payment_id,
                    ]));
                }
            });
            fclose($out);
        }, 'donaciones-'.now()->format('Ymd-His').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** Evita inyección de fórmulas en Excel. */
    public static function csvSafe(mixed $v): mixed
    {
        return is_string($v) && $v !== '' && in_array($v[0], ['=', '+', '-', '@', "\t", "\r"], true) ? "'".$v : $v;
    }

    public static function present(Donation $d): array
    {
        return [
            'uuid' => $d->uuid,
            'amount' => $d->amount,
            'currency' => $d->currency,
            'status' => $d->status,
            'donor_name' => $d->donor_name,
            'donor_email' => Donation::maskEmail($d->donor_email),
            'is_anonymous' => $d->is_anonymous,
            'message' => $d->message,
            'campaign' => $d->campaign?->title,
            'created_at' => $d->created_at?->toIso8601String(),
            'paid_at' => $d->paid_at?->toIso8601String(),
        ];
    }

    private function query(DonationIndexRequest $request, Organization $organization): Builder
    {
        $f = $request->validated();

        return $organization->donations()->getQuery()
            ->when($f['status'] ?? null, fn ($q, $v) => $q->where('status', $v))
            ->when($f['campaign_id'] ?? null, fn ($q, $v) => $q->where('campaign_id', $v))
            ->when($f['from'] ?? null, fn ($q, $v) => $q->where('created_at', '>=', $v))
            ->when($f['to'] ?? null, fn ($q, $v) => $q->where('created_at', '<=', $v.' 23:59:59'))
            ->when($f['q'] ?? null, fn ($q, $v) => $q->where(fn ($w) => $w->where('donor_name', 'like', '%'.$v.'%')->orWhere('donor_email', 'like', '%'.$v.'%')))
            ->orderBy($f['sort'] ?? 'created_at', $f['direction'] ?? 'desc');
    }
}
