<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MetaController extends Controller
{
    public function config(): JsonResponse
    {
        return response()->json([
            'base_domain' => config('charitybox.base_domain'),
            'ads' => config('charitybox.ads'),
            'custom_domain' => [
                'price' => config('charitybox.custom_domain.price'),
                'currency' => config('charitybox.custom_domain.currency'),
                'period_months' => config('charitybox.custom_domain.period_months'),
                'cname_target' => config('charitybox.custom_domain.cname_target'),
            ],
            'donations' => [
                'min_amount' => config('charitybox.donations.min_amount'),
            ],
            'mercadopago_oauth' => filled(config('mercadopago.client_id')),
        ]);
    }

    public function slugAvailability(Request $request): JsonResponse
    {
        $slug = strtolower((string) $request->validate(['slug' => ['required', 'string', 'max:63']])['slug']);

        return response()->json([
            'slug' => $slug,
            'valid' => Organization::isValidSlug($slug),
            'available' => Organization::isValidSlug($slug) && ! Organization::withTrashed()->where('slug', $slug)->exists(),
        ]);
    }
}
