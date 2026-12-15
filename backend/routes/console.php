<?php

use App\Models\Organization;
use App\Models\User;
use App\Services\Audit;
use App\Services\MercadoPago;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

// Vence los dominios personalizados impagos (vuelven a usar solo el subdominio).
Artisan::command('charitybox:expire-domains', function () {
    $expired = Organization::where('custom_domain_status', Organization::DOMAIN_ACTIVE)
        ->where('custom_domain_paid_until', '<', now())->get();
    foreach ($expired as $org) {
        $org->forceFill(['custom_domain_status' => Organization::DOMAIN_EXPIRED])->save();
        Audit::log('custom_domain.expired', $org, organizationId: $org->id);
    }
    $this->info("Dominios vencidos: {$expired->count()}");
})->purpose('Marca como vencidos los dominios personalizados sin pago vigente');

// Renueva tokens OAuth de MercadoPago que vencen en los próximos 15 días.
Artisan::command('charitybox:refresh-mp-tokens', function () {
    Organization::whereNotNull('mp_refresh_token')
        ->where('mp_token_expires_at', '<', now()->addDays(15))
        ->each(fn (Organization $o) => MercadoPago::refresh($o));
})->purpose('Renueva credenciales OAuth de MercadoPago');

// Revisión periódica de accesos (ISO 27001 5.18 / 8.2).
Artisan::command('seguridad:revisar-accesos', function () {
    $this->info('Superadmins:');
    $this->table(['id', 'nombre', 'email', 'último login'], User::where('is_superadmin', true)->get()
        ->map(fn ($u) => [$u->id, $u->name, $u->email, $u->last_login_at?->toDateTimeString() ?? 'nunca']));
    $this->info('Usuarios sin login hace más de 90 días:');
    $this->table(['id', 'nombre', 'email', 'último login'], User::where(fn ($q) => $q->whereNull('last_login_at')->orWhere('last_login_at', '<', now()->subDays(90)))->get()
        ->map(fn ($u) => [$u->id, $u->name, $u->email, $u->last_login_at?->toDateTimeString() ?? 'nunca']));
})->purpose('Lista accesos privilegiados e inactivos');

Artisan::command('charitybox:make-superadmin {email}', function (string $email) {
    $user = User::where('email', strtolower($email))->firstOrFail();
    $user->forceFill(['is_superadmin' => true])->save();
    Audit::log('admin.superadmin_granted', $user, after: ['email' => $user->email]);
    $this->info("{$user->email} ahora es superadmin.");
})->purpose('Otorga acceso de superadmin de la plataforma');

Schedule::command('charitybox:expire-domains')->daily();
Schedule::command('charitybox:refresh-mp-tokens')->daily();
Schedule::command('sanctum:prune-expired --hours=24')->daily();
