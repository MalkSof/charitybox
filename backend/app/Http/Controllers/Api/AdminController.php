<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Services\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/** Panel de la plataforma (Malka Digital). */
class AdminController extends Controller
{
    public function organizations(Request $request): JsonResponse
    {
        Gate::authorize('superadmin');
        $q = (string) ($request->validate(['q' => ['nullable', 'string', 'max:100']])['q'] ?? '');

        $page = Organization::query()
            ->when($q, fn ($w) => $w->where(fn ($x) => $x->where('name', 'like', "%{$q}%")->orWhere('slug', 'like', "%{$q}%")))
            ->withSum(['donations as raised' => fn ($d) => $d->where('status', 'approved')], 'amount')
            ->latest()->paginate(30);

        return response()->json([
            'data' => collect($page->items())->map(fn (Organization $o) => [
                'slug' => $o->slug,
                'name' => $o->name,
                'is_active' => $o->is_active,
                'mercadopago' => $o->hasMercadoPago(),
                'custom_domain' => $o->custom_domain,
                'custom_domain_status' => $o->custom_domain_status,
                'custom_domain_paid_until' => $o->custom_domain_paid_until?->toDateString(),
                'raised' => (float) ($o->raised ?? 0),
                'created_at' => $o->created_at->toDateString(),
                'public_url' => $o->publicUrl(),
            ]),
            'meta' => ['total' => $page->total(), 'current_page' => $page->currentPage(), 'last_page' => $page->lastPage()],
            'stats' => [
                'organizations' => Organization::count(),
                'with_mercadopago' => Organization::whereNotNull('mp_access_token')->count(),
                'custom_domains' => Organization::where('custom_domain_status', Organization::DOMAIN_ACTIVE)->count(),
            ],
        ]);
    }

    public function toggle(Organization $organization): JsonResponse
    {
        Gate::authorize('superadmin');
        $before = ['is_active' => $organization->is_active];
        $organization->forceFill(['is_active' => ! $organization->is_active])->save();
        Audit::log('admin.organization_toggled', $organization, $before, ['is_active' => $organization->is_active], $organization->id);

        return response()->json(['is_active' => $organization->is_active]);
    }
}
