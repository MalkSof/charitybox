<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\Organization;
use App\Services\TenantResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class PublicOrganizationController extends Controller
{
    public function resolve(Request $request): JsonResponse
    {
        $host = (string) $request->validate(['host' => ['required', 'string', 'max:253']])['host'];
        $org = TenantResolver::fromHost($host);

        abort_unless($org, 404);

        return response()->json(['slug' => $org->slug]);
    }

    public function show(string $slug): JsonResponse
    {
        $org = Organization::where('slug', $slug)->where('is_active', true)->firstOrFail();

        $campaigns = $org->campaigns()
            ->where('is_active', true)
            ->where(fn ($q) => $q->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->withSum(['donations as raised' => fn ($q) => $q->where('status', 'approved')], 'amount')
            ->withCount(['donations as donors_count' => fn ($q) => $q->where('status', 'approved')])
            ->orderBy('sort_order')->orderBy('id')
            ->get()
            ->map(fn (Campaign $c) => [
                'id' => $c->id,
                'title' => $c->title,
                'slug' => $c->slug,
                'description' => $c->description,
                'goal_amount' => $c->goal_amount,
                'raised' => (float) ($c->raised ?? 0),
                'donors_count' => $c->donors_count,
                'suggested_amounts' => $c->suggested_amounts ?: config('charitybox.donations.default_suggested'),
                'ends_at' => $c->ends_at?->toIso8601String(),
            ]);

        $recent = $org->donations()->where('status', 'approved')
            ->latest('paid_at')->limit(10)
            ->get(['donor_name', 'is_anonymous', 'amount', 'message', 'paid_at', 'campaign_id'])
            ->map(fn (Donation $d) => [
                'name' => $d->publicDonorName(),
                'amount' => $d->amount,
                'message' => $d->is_anonymous ? null : $d->message,
                'paid_at' => $d->paid_at?->toIso8601String(),
                'campaign_id' => $d->campaign_id,
            ]);

        return response()->json([
            'organization' => [
                'name' => $org->name,
                'slug' => $org->slug,
                'description' => $org->description,
                'primary_color' => $org->primary_color,
                'logo_url' => $org->logo_path ? Storage::disk('public')->url($org->logo_path) : null,
                'website' => $org->website,
                'contact_email' => $org->contact_email,
                'accepts_payments' => $org->hasMercadoPago(),
                'public_url' => $org->publicUrl(),
            ],
            'campaigns' => $campaigns,
            'recent_donations' => $recent,
            'ads' => config('charitybox.ads'),
        ]);
    }
}
