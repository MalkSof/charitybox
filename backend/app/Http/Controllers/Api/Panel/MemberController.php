<?php

namespace App\Http\Controllers\Api\Panel;

use App\Http\Controllers\Controller;
use App\Http\Requests\AddMemberRequest;
use App\Models\Organization;
use App\Models\User;
use App\Services\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class MemberController extends Controller
{
    public function index(Organization $organization): JsonResponse
    {
        Gate::authorize('org', [$organization, 'equipo.gestionar']);

        return response()->json(['data' => $organization->members()->orderBy('name')->get()->map(fn (User $u) => [
            'id' => $u->id, 'name' => $u->name, 'email' => $u->email, 'role' => $u->pivot->role,
        ])]);
    }

    public function store(AddMemberRequest $request, Organization $organization): JsonResponse
    {
        $data = $request->validated();
        $user = User::where('email', strtolower($data['email']))->first();
        abort_unless($user, 422, 'Esa persona tiene que crear su cuenta en CharityBox primero.');
        abort_if($organization->members()->whereKey($user->id)->exists(), 422, 'Ya es parte del equipo.');

        $organization->members()->attach($user->id, ['role' => $data['role']]);
        Audit::log('member.added', $organization, after: ['user_id' => $user->id, 'role' => $data['role']], organizationId: $organization->id);

        return response()->json(['ok' => true], 201);
    }

    public function destroy(Request $request, Organization $organization, User $user): JsonResponse
    {
        Gate::authorize('org', [$organization, 'equipo.gestionar']);
        $role = $user->roleIn($organization);
        abort_unless($role, 404);
        abort_if($role === 'owner', 422, 'No se puede quitar al dueño de la institución.');

        $organization->members()->detach($user->id);
        Audit::log('member.removed', $organization, before: ['user_id' => $user->id, 'role' => $role], organizationId: $organization->id);

        return response()->json(['ok' => true]);
    }
}
