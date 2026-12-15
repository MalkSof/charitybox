<?php

namespace Database\Factories;

use App\Models\Campaign;
use App\Models\Organization;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/** @extends Factory<Campaign> */
class CampaignFactory extends Factory
{
    public function definition(): array
    {
        $title = fake()->randomElement(['Alcancía general', 'Kimjá de Pesaj', 'Becas', 'Comedor', 'Ayuda a familias']);

        return [
            'organization_id' => Organization::factory(),
            'title' => $title,
            'slug' => Str::slug($title).'-'.fake()->unique()->numberBetween(1, 99999),
            'description' => fake()->paragraph(),
            'goal_amount' => fake()->randomElement([null, 500000, 1000000, 2500000]),
            'suggested_amounts' => [1000, 2500, 5000, 10000],
            'is_active' => true,
        ];
    }
}
