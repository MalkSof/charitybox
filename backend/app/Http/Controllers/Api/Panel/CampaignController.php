<?php

namespace App\Http\Controllers\Api\Panel;

use App\Http\Controllers\Controller;
use App\Http\Requests\CampaignRequest;
use App\Models\Campaign;
use App\Models\Organization;
use App\Services\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

class CampaignController extends Controller
{
    public function index(Organization $organization): JsonResponse
    {
        Gate::authorize('org', [$organization, 'alcancias.ver']);

        $campaigns = $organization->campaigns()
            ->withSum(['donations as raised' => fn ($q) => $q->where('status', 'approved')], 'amount')
            ->withCount(['donations as donors_count' => fn ($q) => $q->where('status', 'approved')])
            ->orderBy('sort_order')->orderBy('id')->get()
            ->map(fn (Campaign $c) => $this->present($c));

        return response()->json(['data' => $campaigns]);
    }

    public function store(CampaignRequest $request, Organization $organization): JsonResponse
    {
        $data = $request->validated();
        $data['slug'] ??= $this->uniqueSlug($organization, $data['title']);
        $campaign = $organization->campaigns()->create($data);
        Audit::log('campaign.created', $campaign, after: $campaign->only('title', 'slug', 'goal_amount', 'is_active'));

        return response()->json(['data' => $this->present($campaign)], 201);
    }

    public function update(CampaignRequest $request, Organization $organization, Campaign $campaign): JsonResponse
    {
        $data = $request->validated();
        $before = $campaign->only(array_keys($data));
        $campaign->update($data);
        Audit::log('campaign.updated', $campaign, $before, $campaign->only(array_keys($data)));

        return response()->json(['data' => $this->present($campaign)]);
    }

    public function destroy(Organization $organization, Campaign $campaign): JsonResponse
    {
        Gate::authorize('org', [$organization, 'alcancias.eliminar']);
        Audit::log('campaign.deleted', $campaign, $campaign->only('title', 'slug'));
        $campaign->delete();

        return response()->json(['ok' => true]);
    }

    private function uniqueSlug(Organization $org, string $title): string
    {
        $base = Str::slug($title) ?: 'alcancia';
        $slug = $base;
        $i = 2;
        while ($org->campaigns()->withTrashed()->where('slug', $slug)->exists()) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }

    private function present(Campaign $c): array
    {
        return [
            'id' => $c->id,
            'title' => $c->title,
            'slug' => $c->slug,
            'description' => $c->description,
            'goal_amount' => $c->goal_amount,
            'suggested_amounts' => $c->suggested_amounts,
            'is_active' => (bool) $c->is_active,
            'ends_at' => $c->ends_at?->toIso8601String(),
            'sort_order' => $c->sort_order,
            'raised' => (float) ($c->raised ?? 0),
            'donors_count' => (int) ($c->donors_count ?? 0),
        ];
    }
}
