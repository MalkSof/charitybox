<?php

namespace App\Http\Controllers\Api\Panel;

use App\Http\Controllers\Controller;
use App\Models\Donation;
use App\Models\Organization;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;

class DashboardController extends Controller
{
    public function __invoke(Organization $organization): JsonResponse
    {
        Gate::authorize('org', [$organization, 'dashboard.ver']);

        $approved = $organization->donations()->where('status', 'approved');

        $monthly = (clone $approved)
            ->where('paid_at', '>=', now()->subMonths(11)->startOfMonth())
            ->get(['amount', 'paid_at'])
            ->groupBy(fn (Donation $d) => $d->paid_at->format('Y-m'))
            ->map(fn ($g) => round($g->sum('amount'), 2));

        $series = collect(range(11, 0))->map(function ($i) use ($monthly) {
            $key = now()->subMonths($i)->format('Y-m');

            return ['month' => $key, 'total' => (float) ($monthly[$key] ?? 0)];
        });

        return response()->json([
            'organization' => [
                'name' => $organization->name,
                'slug' => $organization->slug,
                'description' => $organization->description,
                'primary_color' => $organization->primary_color,
                'contact_email' => $organization->contact_email,
                'website' => $organization->website,
                'thank_you_message' => $organization->thank_you_message,
                'logo_url' => $organization->logo_path ? Storage::disk('public')->url($organization->logo_path) : null,
                'public_url' => $organization->publicUrl(),
                'subdomain_url' => config('charitybox.scheme').'://'.$organization->subdomainHost(),
                'mercadopago_connected' => $organization->hasMercadoPago(),
            ],
            'stats' => [
                'total' => (float) (clone $approved)->sum('amount'),
                'count' => (clone $approved)->count(),
                'this_month' => (float) (clone $approved)->where('paid_at', '>=', now()->startOfMonth())->sum('amount'),
                'donors' => (clone $approved)->whereNotNull('donor_email')->distinct('donor_email')->count('donor_email'),
                'pending' => $organization->donations()->whereIn('status', ['pending', 'in_process'])->count(),
            ],
            'monthly' => $series,
            'recent' => $organization->donations()->with('campaign:id,title')->latest()->limit(8)->get()
                ->map(fn (Donation $d) => DonationController::present($d)),
        ]);
    }
}
