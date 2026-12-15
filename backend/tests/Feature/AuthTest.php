<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_registro_crea_institucion_con_subdominio_y_alcancia(): void
    {
        $res = $this->postJson('/api/auth/register', [
            'name' => 'Ana', 'email' => 'ana@example.com',
            'password' => 'Segura-Clave-2026', 'password_confirmation' => 'Segura-Clave-2026',
            'organization_name' => 'Jabad Belgrano',
        ])->assertCreated();

        $res->assertJsonPath('organization.slug', 'jabad-belgrano')
            ->assertJsonPath('organization.public_url', 'https://jabad-belgrano.charitybox.com');
        $org = Organization::where('slug', 'jabad-belgrano')->first();
        $this->assertSame('owner', User::where('email', 'ana@example.com')->first()->roleIn($org));
        $this->assertSame(1, $org->campaigns()->count());
    }

    public function test_registro_rechaza_subdominio_reservado_y_clave_debil(): void
    {
        $this->postJson('/api/auth/register', [
            'name' => 'X', 'email' => 'x@example.com', 'password' => 'corta', 'password_confirmation' => 'corta',
            'organization_name' => 'Algo', 'slug' => 'admin',
        ])->assertUnprocessable()->assertJsonValidationErrors(['password', 'slug']);
    }

    public function test_slug_duplicado_se_numera(): void
    {
        Organization::factory()->create(['slug' => 'jabad']);
        $this->assertSame('jabad-2', Organization::uniqueSlugFrom('Jabad'));
    }

    public function test_login_con_credenciales_invalidas_es_generico(): void
    {
        User::factory()->create(['email' => 'a@example.com']);
        $this->postJson('/api/auth/login', ['email' => 'a@example.com', 'password' => 'mala'])
            ->assertUnprocessable()->assertJsonPath('errors.email.0', 'Credenciales inválidas.');
    }

    public function test_login_devuelve_token_y_me_lista_permisos(): void
    {
        $user = User::factory()->create(['email' => 'a@example.com']);
        $org = Organization::factory()->create();
        $org->members()->attach($user->id, ['role' => 'viewer']);

        $token = $this->postJson('/api/auth/login', ['email' => 'a@example.com', 'password' => 'password'])->assertOk()->json('token');

        $this->withToken($token)->getJson('/api/me')->assertOk()
            ->assertJsonPath('organizations.0.role', 'viewer')
            ->assertJsonMissingPath('user.password');
    }

    public function test_invitado_no_accede_al_panel(): void
    {
        $org = Organization::factory()->create();
        $this->getJson("/api/organizations/{$org->slug}/dashboard")->assertUnauthorized();
        $this->getJson('/api/me')->assertUnauthorized();
    }
}
