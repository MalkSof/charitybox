<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Models\Organization;
use App\Models\User;
use App\Services\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(RegisterRequest $request): JsonResponse
    {
        $data = $request->validated();

        [$user, $org] = DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => $data['name'],
                'email' => strtolower($data['email']),
                'password' => $data['password'],
            ]);

            $org = new Organization([
                'name' => $data['organization_name'],
                'slug' => $data['slug'] ?? Organization::uniqueSlugFrom($data['organization_name']),
                'contact_email' => strtolower($data['email']),
            ]);
            $org->save();
            $org->members()->attach($user->id, ['role' => 'owner']);

            $org->campaigns()->create([
                'title' => 'Alcancía general',
                'slug' => 'general',
                'description' => 'Tu aporte ayuda a sostener todas nuestras actividades.',
                'suggested_amounts' => config('charitybox.donations.default_suggested'),
            ]);

            return [$user, $org];
        });

        Audit::log('auth.register', $user, after: ['email' => $user->email], userId: $user->id);
        Audit::log('organization.created', $org, after: $org->only('name', 'slug'), organizationId: $org->id, userId: $user->id);

        return response()->json([
            'token' => $this->issueToken($user, 'web'),
            'organization' => ['slug' => $org->slug, 'public_url' => $org->publicUrl()],
        ], 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = User::where('email', strtolower($data['email']))->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            Audit::log('auth.login_failed', after: ['email' => strtolower($data['email'])]);
            throw ValidationException::withMessages(['email' => 'Credenciales inválidas.']);
        }

        $user->forceFill(['last_login_at' => now()])->save();
        Audit::log('auth.login', $user, userId: $user->id);

        return response()->json(['token' => $this->issueToken($user, $data['device_name'] ?? 'web')]);
    }

    public function logout(Request $request): JsonResponse
    {
        Audit::log('auth.logout', $request->user());
        $request->user()->currentAccessToken()?->delete();

        return response()->json(['ok' => true]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'user' => $user->only('id', 'name', 'email') + ['is_superadmin' => $user->is_superadmin],
            'organizations' => $user->organizations()->orderBy('name')->get()->map(fn (Organization $o) => [
                'slug' => $o->slug,
                'name' => $o->name,
                'role' => $o->pivot->role,
                'can' => config('roles.'.$o->pivot->role, []),
                'public_url' => $o->publicUrl(),
            ]),
        ]);
    }

    private function issueToken(User $user, string $name): string
    {
        return $user->createToken(substr($name, 0, 80), ['panel'], now()->addDays(30))->plainTextToken;
    }
}
