<?php

namespace Database\Factories;

use App\Models\Organization;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<Organization> */
class OrganizationFactory extends Factory
{
    public function definition(): array
    {
        $name = 'Comunidad '.fake()->unique()->lastName();

        return [
            'name' => $name,
            'slug' => Str::slug($name).'-'.fake()->unique()->numberBetween(10, 99999),
            'description' => fake()->sentence(12),
            'primary_color' => '#0f766e',
            'contact_email' => fake()->safeEmail(),
        ];
    }

    public function withMercadoPago(): static
    {
        return $this->afterCreating(fn (Organization $o) => $o->forceFill([
            'mp_access_token' => 'TEST-123456-abcdef',
            'mp_connected_at' => now(),
        ])->save());
    }
}
