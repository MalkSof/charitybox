<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PanelTest extends TestCase
{
    use RefreshDatabase;

    private function member(Organization $org, string $role): User
    {
        $user = User::factory()->create();
        $org->members()->attach($user->id, ['role' => $role]);
        Sanctum::actingAs($user, ['panel']);

        return $user;
    }

    public function test_owner_ve_dashboard(): void
    {
        $org = Organization::factory()->create();
        $this->member($org, 'owner');
        $this->getJson("/api/organizations/{$org->slug}/dashboard")->assertOk()
            ->assertJsonPath('organization.slug', $org->slug)
            ->assertJsonMissingPath('organization.mp_access_token');
    }

    public function test_usuario_de_otra_institucion_recibe_403(): void
    {
        $mine = Organization::factory()->create();
        $other = Organization::factory()->create();
        $this->member($mine, 'owner');

        $this->getJson("/api/organizations/{$other->slug}/dashboard")->assertForbidden();
        $this->getJson("/api/organizations/{$other->slug}/donations")->assertForbidden();
        $this->putJson("/api/organizations/{$other->slug}", ['name' => 'Hackeada'])->assertForbidden();
    }

    public function test_no_se_puede_editar_alcancia_de_otra_institucion_idor(): void
    {
        $mine = Organization::factory()->create();
        $foreign = Campaign::factory()->create();
        $this->member($mine, 'owner');

        $this->putJson("/api/organizations/{$mine->slug}/campaigns/{$foreign->id}", ['title' => 'Mía'])->assertNotFound();
        $this->deleteJson("/api/organizations/{$mine->slug}/campaigns/{$foreign->id}")->assertNotFound();
        $this->assertNotSame('Mía', $foreign->fresh()->title);
    }

    public function test_viewer_no_puede_crear_alcancias_ni_exportar(): void
    {
        $org = Organization::factory()->create();
        $this->member($org, 'viewer');

        $this->postJson("/api/organizations/{$org->slug}/campaigns", ['title' => 'Nueva'])->assertForbidden();
        $this->get("/api/organizations/{$org->slug}/donations/export")->assertForbidden();
        $this->getJson("/api/organizations/{$org->slug}/mercadopago")->assertForbidden();
    }

    public function test_admin_crea_alcancia_y_queda_auditado(): void
    {
        $org = Organization::factory()->create();
        $this->member($org, 'admin');

        $this->postJson("/api/organizations/{$org->slug}/campaigns", [
            'title' => 'Kimjá de Pesaj', 'goal_amount' => 100000, 'suggested_amounts' => [1000, 5000],
        ])->assertCreated()->assertJsonPath('data.slug', 'kimja-de-pesaj');

        $this->assertTrue(AuditLog::where('action', 'campaign.created')->exists());
    }

    public function test_validacion_de_alcancia_devuelve_422(): void
    {
        $org = Organization::factory()->create();
        $this->member($org, 'owner');
        $this->postJson("/api/organizations/{$org->slug}/campaigns", ['title' => '', 'goal_amount' => -5])
            ->assertUnprocessable()->assertJsonValidationErrors(['title', 'goal_amount']);
    }

    public function test_listado_de_donaciones_enmascara_email_y_export_neutraliza_formulas(): void
    {
        $org = Organization::factory()->create();
        $this->member($org, 'owner');
        $d = new Donation(['amount' => 1000, 'donor_name' => '=HYPERLINK("x")', 'donor_email' => 'juanperez@example.com']);
        $d->organization()->associate($org);
        $d->forceFill(['status' => 'approved', 'paid_at' => now()])->save();

        $this->getJson("/api/organizations/{$org->slug}/donations")->assertOk()
            ->assertJsonPath('data.0.donor_email', 'ju•••••••@example.com');

        $csv = $this->get("/api/organizations/{$org->slug}/donations/export")->assertOk()->streamedContent();
        $this->assertStringContainsString("'=HYPERLINK", $csv);
        $this->assertTrue(AuditLog::where('action', 'donations.exported')->exists());
    }

    public function test_no_se_puede_quitar_al_owner(): void
    {
        $org = Organization::factory()->create();
        $owner = $this->member($org, 'owner');
        $this->deleteJson("/api/organizations/{$org->slug}/members/{$owner->id}")->assertUnprocessable();
    }

    public function test_dominio_personalizado_no_puede_ser_de_la_plataforma(): void
    {
        $org = Organization::factory()->create();
        $this->member($org, 'owner');
        $this->putJson("/api/organizations/{$org->slug}/custom-domain", ['domain' => 'otra.charitybox.com'])
            ->assertUnprocessable();
        $this->putJson("/api/organizations/{$org->slug}/custom-domain", ['domain' => 'https://Donar.MiShul.org/'])
            ->assertOk()->assertJsonPath('domain', 'donar.mishul.org')->assertJsonPath('status', 'pending_payment');
    }

    public function test_solo_superadmin_ve_el_admin(): void
    {
        $org = Organization::factory()->create();
        $this->member($org, 'owner');
        $this->getJson('/api/admin/organizations')->assertForbidden();

        $admin = User::factory()->create();
        $admin->forceFill(['is_superadmin' => true])->save();
        Sanctum::actingAs($admin, ['panel']);
        $this->getJson('/api/admin/organizations')->assertOk()->assertJsonPath('stats.organizations', 1);
    }

    public function test_el_log_de_auditoria_es_append_only(): void
    {
        $log = AuditLog::create(['action' => 'x']);
        $this->expectException(\LogicException::class);
        $log->delete();
    }
}
