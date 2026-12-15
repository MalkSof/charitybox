<?php

namespace Database\Seeders;

use App\Models\Campaign;
use App\Models\Donation;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Database\Seeder;

/** Datos de demo (nunca datos reales). */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $admin = User::factory()->create(['name' => 'Admin Plataforma', 'email' => 'admin@charitybox.test', 'password' => 'Demo-Charity-2026']);
        $admin->forceFill(['is_superadmin' => true])->save();

        $owner = User::factory()->create(['name' => 'Dueño Demo', 'email' => 'demo@charitybox.test', 'password' => 'Demo-Charity-2026']);

        $org = Organization::create([
            'name' => 'Kehilá Demo',
            'slug' => 'demo',
            'description' => 'Comunidad de ejemplo para probar CharityBox. Cada aporte se transforma en ayuda concreta.',
            'primary_color' => '#0f766e',
            'contact_email' => 'demo@charitybox.test',
            'thank_you_message' => '¡Todá rabá! Tu tzedaká ya está ayudando.',
        ]);
        $org->members()->attach($owner->id, ['role' => 'owner']);

        $campaigns = collect([
            ['title' => 'Alcancía general', 'slug' => 'general', 'goal_amount' => null],
            ['title' => 'Kimjá de Pesaj', 'slug' => 'kimja-pesaj', 'goal_amount' => 3000000],
            ['title' => 'Becas para estudiantes', 'slug' => 'becas', 'goal_amount' => 1500000],
        ])->map(fn ($c, $i) => $org->campaigns()->create($c + [
            'description' => 'Ayudanos a llegar a la meta. Cada peso cuenta.',
            'suggested_amounts' => [1000, 2500, 5000, 18000],
            'sort_order' => $i,
        ]));

        foreach (range(1, 40) as $i) {
            $d = new Donation([
                'amount' => fake()->randomElement([1000, 1800, 2500, 3600, 5000, 10000, 18000]),
                'donor_name' => fake()->name(),
                'donor_email' => fake()->safeEmail(),
                'is_anonymous' => fake()->boolean(20),
                'message' => fake()->boolean(30) ? fake()->sentence() : null,
            ]);
            $d->organization()->associate($org);
            $d->campaign()->associate($campaigns->random());
            $d->forceFill(['status' => 'approved', 'paid_at' => now()->subDays(fake()->numberBetween(0, 300))])->save();
        }
    }
}
