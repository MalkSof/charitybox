<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_superadmin')->default(false)->after('password');
            $table->timestamp('last_login_at')->nullable();
        });

        Schema::create('organizations', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('name');
            $table->string('slug', 63)->unique();
            $table->text('description')->nullable();
            $table->string('logo_path')->nullable();
            $table->string('primary_color', 7)->default('#0f766e');
            $table->string('contact_email')->nullable();
            $table->string('website')->nullable();
            $table->string('thank_you_message', 500)->nullable();
            // MercadoPago (credenciales del vendedor: Sensible, cifradas)
            $table->text('mp_access_token')->nullable();
            $table->text('mp_refresh_token')->nullable();
            $table->string('mp_public_key')->nullable();
            $table->string('mp_user_id')->nullable();
            $table->timestamp('mp_token_expires_at')->nullable();
            $table->timestamp('mp_connected_at')->nullable();
            // Dominio personalizado (servicio pago)
            $table->string('custom_domain')->nullable()->unique();
            $table->string('custom_domain_status', 20)->default('none');
            $table->timestamp('custom_domain_paid_until')->nullable();
            $table->timestamp('custom_domain_verified_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('organization_user', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('role', 20);
            $table->timestamps();
            $table->unique(['organization_id', 'user_id']);
        });

        Schema::create('campaigns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('slug', 80);
            $table->text('description')->nullable();
            $table->decimal('goal_amount', 14, 2)->nullable();
            $table->json('suggested_amounts')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamp('ends_at')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
            $table->unique(['organization_id', 'slug']);
        });

        Schema::create('donations', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignId('campaign_id')->nullable()->constrained()->nullOnDelete();
            $table->decimal('amount', 14, 2);
            $table->string('currency', 3)->default('ARS');
            $table->string('donor_name')->nullable();
            $table->string('donor_email')->nullable();
            $table->string('message', 500)->nullable();
            $table->boolean('is_anonymous')->default(false);
            $table->string('status', 20)->default('pending')->index();
            $table->string('mp_preference_id')->nullable();
            $table->string('mp_payment_id')->nullable()->index();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
            $table->index(['organization_id', 'status']);
        });

        Schema::create('platform_payments', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')->constrained()->cascadeOnDelete();
            $table->string('concept', 40);
            $table->decimal('amount', 14, 2);
            $table->string('currency', 3)->default('ARS');
            $table->unsignedSmallInteger('period_months')->default(12);
            $table->string('status', 20)->default('pending');
            $table->string('mp_preference_id')->nullable();
            $table->string('mp_payment_id')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->index();
            $table->foreignId('organization_id')->nullable()->index();
            $table->string('action', 80);
            $table->string('auditable_type')->nullable();
            $table->unsignedBigInteger('auditable_id')->nullable();
            $table->json('before')->nullable();
            $table->json('after')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('platform_payments');
        Schema::dropIfExists('donations');
        Schema::dropIfExists('campaigns');
        Schema::dropIfExists('organization_user');
        Schema::dropIfExists('organizations');
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['is_superadmin', 'last_login_at']);
        });
    }
};
