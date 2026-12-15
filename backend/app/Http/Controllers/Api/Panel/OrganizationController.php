<?php

namespace App\Http\Controllers\Api\Panel;

use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateOrganizationRequest;
use App\Models\Organization;
use App\Services\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;

class OrganizationController extends Controller
{
    public function update(UpdateOrganizationRequest $request, Organization $organization): JsonResponse
    {
        $before = $organization->only(array_keys($request->validated()));
        $organization->update($request->validated());
        Audit::log('organization.updated', $organization, $before, $organization->only(array_keys($request->validated())), $organization->id);

        return response()->json(['ok' => true]);
    }

    public function uploadLogo(Request $request, Organization $organization): JsonResponse
    {
        Gate::authorize('org', [$organization, 'institucion.editar']);
        // Sin SVG: puede contener scripts.
        $request->validate(['logo' => ['required', 'file', 'mimes:png,jpg,jpeg,webp', 'max:1024', 'dimensions:max_width=2000,max_height=2000']]);

        $old = $organization->logo_path;
        $path = $request->file('logo')->store('logos', 'public');
        $organization->forceFill(['logo_path' => $path])->save();
        if ($old) {
            Storage::disk('public')->delete($old);
        }
        Audit::log('organization.logo_updated', $organization, organizationId: $organization->id);

        return response()->json(['logo_url' => Storage::disk('public')->url($path)]);
    }
}
