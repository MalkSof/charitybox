<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\Donation;
use App\Models\Organization;
use App\Models\PlatformPayment;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PublicDonationTest extends TestCase
{
    use RefreshDatabase;

    public function test_resuelve_subdominio_y_dominio_propio(): void
    {
        $org = Organization::factory()->create(['slug' => 'jabad']);
        $this->getJson('/api/public/resolve?host=jabad.charitybox.com')->assertOk()->assertJsonPath('slug', 'jabad');
        $this->getJson('/api/public/resolve?host=nada.charitybox.com')->assertNotFound();
        $this->getJson('/api/public/resolve?host=charitybox.com')->assertNotFound();

        $org->forceFill(['custom_domain' => 'donar.jabad.org', 'custom_domain_status' => 'active', 'custom_domain_paid_until' => now()->addMonth()])->save();
        $this->getJson('/api/public/resolve?host=donar.jabad.org')->assertOk()->assertJsonPath('slug', 'jabad');

        $org->forceFill(['custom_domain_paid_until' => now()->subDay()])->save();
        $this->getJson('/api/public/resolve?host=donar.jabad.org')->assertNotFound();
    }

    public function test_pagina_publica_muestra_alcancias_y_publicidad_sin_datos_privados(): void
    {
        $org = Organization::factory()->withMercadoPago()->create();
        Campaign::factory()->for($org)->create();

        $this->getJson("/api/public/organizations/{$org->slug}")->assertOk()
            ->assertJsonPath('organization.accepts_payments', true)
            ->assertJsonPath('ads.brand', 'Malka Digital')
            ->assertJsonMissingPath('organization.mp_access_token')
            ->assertJsonCount(1, 'campaigns');
    }

    public function test_donar_crea_preferencia_en_mercadopago(): void
    {
        Http::fake(['*/checkout/preferences' => Http::response(['id' => 'pref-1', 'init_point' => 'https://mp.test/checkout'])]);
        $org = Organization::factory()->withMercadoPago()->create();
        $campaign = Campaign::factory()->for($org)->create();

        $this->postJson("/api/public/organizations/{$org->slug}/donations", [
            'campaign_id' => $campaign->id, 'amount' => 1800, 'donor_name' => 'Leo', 'donor_email' => 'leo@example.com',
        ])->assertCreated()->assertJsonPath('checkout_url', 'https://mp.test/checkout');

        Http::assertSent(fn ($r) => $r['items'][0]['unit_price'] == 1800
            && $r->hasHeader('Authorization', 'Bearer TEST-123456-abcdef')
            && str_contains($r['notification_url'], $org->uuid));
        $this->assertSame('pending', Donation::first()->status);
    }

    public function test_no_se_puede_donar_a_alcancia_de_otra_institucion(): void
    {
        $org = Organization::factory()->withMercadoPago()->create();
        $foreign = Campaign::factory()->create();
        $this->postJson("/api/public/organizations/{$org->slug}/donations", ['campaign_id' => $foreign->id, 'amount' => 1000])
            ->assertUnprocessable();
    }

    public function test_monto_minimo_y_sin_mercadopago(): void
    {
        $org = Organization::factory()->withMercadoPago()->create();
        $this->postJson("/api/public/organizations/{$org->slug}/donations", ['amount' => 1])->assertUnprocessable();

        $sin = Organization::factory()->create();
        $this->postJson("/api/public/organizations/{$sin->slug}/donations", ['amount' => 1000])->assertUnprocessable();
    }

    public function test_return_url_ajena_se_ignora(): void
    {
        Http::fake(['*/checkout/preferences' => Http::response(['id' => 'p', 'init_point' => 'https://mp.test/c'])]);
        $org = Organization::factory()->withMercadoPago()->create(['slug' => 'shul']);
        $this->postJson('/api/public/organizations/shul/donations', ['amount' => 1000, 'return_url' => 'https://evil.com/robar'])->assertCreated();
        Http::assertSent(fn ($r) => str_starts_with($r['back_urls']['success'], 'https://shul.charitybox.com/gracias'));
    }

    public function test_webhook_aprueba_donacion_consultando_la_api(): void
    {
        $org = Organization::factory()->withMercadoPago()->create();
        $d = new Donation(['amount' => 2500]);
        $d->organization()->associate($org);
        $d->save();

        Http::fake(['*/v1/payments/999' => Http::response([
            'id' => 999, 'status' => 'approved', 'external_reference' => $d->uuid, 'transaction_amount' => 2500,
        ])]);

        // El cuerpo dice "approved" con otro monto: se ignora, manda la API.
        $this->postJson("/api/webhooks/mercadopago/donations/{$org->uuid}", ['type' => 'payment', 'data' => ['id' => '999']])->assertOk();

        $d->refresh();
        $this->assertSame('approved', $d->status);
        $this->assertSame('999', $d->mp_payment_id);
        $this->assertNotNull($d->paid_at);
    }

    public function test_webhook_ignora_monto_distinto(): void
    {
        $org = Organization::factory()->withMercadoPago()->create();
        $d = new Donation(['amount' => 2500]);
        $d->organization()->associate($org);
        $d->save();
        Http::fake(['*/v1/payments/5' => Http::response(['id' => 5, 'status' => 'approved', 'external_reference' => $d->uuid, 'transaction_amount' => 1])]);

        $this->postJson("/api/webhooks/mercadopago/donations/{$org->uuid}", ['type' => 'payment', 'data' => ['id' => '5']])->assertOk();
        $this->assertSame('pending', $d->fresh()->status);
    }

    public function test_webhook_con_firma_invalida_se_rechaza(): void
    {
        config(['mercadopago.webhook_secret' => 'secreto']);
        $org = Organization::factory()->withMercadoPago()->create();
        $this->postJson("/api/webhooks/mercadopago/donations/{$org->uuid}", ['type' => 'payment', 'data' => ['id' => '1']], ['x-signature' => 'ts=1,v1=falso'])
            ->assertUnauthorized();
    }

    public function test_webhook_con_firma_valida(): void
    {
        config(['mercadopago.webhook_secret' => 'secreto']);
        $org = Organization::factory()->withMercadoPago()->create();
        Http::fake(['*/v1/payments/77' => Http::response(['id' => 77, 'status' => 'approved', 'external_reference' => 'x', 'transaction_amount' => 1])]);
        $v1 = hash_hmac('sha256', 'id:77;request-id:req-1;ts:123;', 'secreto');
        $this->postJson("/api/webhooks/mercadopago/donations/{$org->uuid}", ['type' => 'payment', 'data' => ['id' => '77']], ['x-signature' => "ts=123,v1={$v1}", 'x-request-id' => 'req-1'])
            ->assertOk();
    }

    public function test_pago_de_dominio_activa_periodo(): void
    {
        config(['mercadopago.platform_access_token' => 'APP_USR-plataforma']);
        $org = Organization::factory()->create(['slug' => 'shul']);
        $org->forceFill(['custom_domain' => 'donar.shul.org', 'custom_domain_status' => 'pending_payment'])->save();
        $pp = new PlatformPayment(['concept' => 'custom_domain', 'amount' => 60000, 'period_months' => 12]);
        $pp->organization()->associate($org);
        $pp->save();

        Http::fake(['*/v1/payments/10' => Http::response(['id' => 10, 'status' => 'approved', 'external_reference' => $pp->uuid, 'transaction_amount' => 60000])]);
        $this->postJson('/api/webhooks/mercadopago/platform', ['type' => 'payment', 'data' => ['id' => '10']])->assertOk();

        $org->refresh();
        $this->assertSame('pending_dns', $org->custom_domain_status);
        $this->assertTrue($org->custom_domain_paid_until->isAfter(now()->addMonths(11)));
    }

    public function test_domain_check_para_tls_on_demand(): void
    {
        Organization::factory()->create(['slug' => 'shul']);
        $this->get('/api/internal/domain-check?domain=shul.charitybox.com')->assertOk();
        $this->get('/api/internal/domain-check?domain=random.com')->assertNotFound();
    }
}
