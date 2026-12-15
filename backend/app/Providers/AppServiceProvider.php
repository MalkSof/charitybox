<?php

namespace App\Providers;

use App\Models\Organization;
use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        // Autorización por permiso dentro de una institución (deny by default).
        Gate::define('org', fn (User $user, Organization $organization, string $permission) => $user->canIn($organization, $permission));
        Gate::define('superadmin', fn (User $user) => $user->is_superadmin);

        Password::defaults(fn () => Password::min(12)->mixedCase()->numbers()
            ->when(app()->isProduction(), fn ($p) => $p->uncompromised()));

        RateLimiter::for('auth', fn (Request $r) => [
            Limit::perMinute(5)->by(strtolower((string) $r->input('email')).'|'.$r->ip()),
            Limit::perMinute(20)->by($r->ip()),
        ]);
        RateLimiter::for('public', fn (Request $r) => Limit::perMinute(120)->by($r->ip()));
        RateLimiter::for('donations', fn (Request $r) => Limit::perMinute(10)->by($r->ip()));
        RateLimiter::for('webhooks', fn (Request $r) => Limit::perMinute(300)->by($r->ip()));
    }
}
