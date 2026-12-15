<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

/**
 * Clasificación: Público (nombre, descripción, colores) + Sensible (credenciales de MercadoPago, cifradas).
 */
class Organization extends Model
{
    use HasFactory, SoftDeletes;

    public const DOMAIN_NONE = 'none';
    public const DOMAIN_PENDING_PAYMENT = 'pending_payment';
    public const DOMAIN_PENDING_DNS = 'pending_dns';
    public const DOMAIN_ACTIVE = 'active';
    public const DOMAIN_EXPIRED = 'expired';

    protected $fillable = [
        'name', 'slug', 'description', 'primary_color', 'contact_email', 'website', 'thank_you_message',
    ];

    protected $hidden = [
        'mp_access_token', 'mp_refresh_token', 'mp_user_id', 'id',
    ];

    protected function casts(): array
    {
        return [
            'mp_access_token' => 'encrypted',
            'mp_refresh_token' => 'encrypted',
            'mp_token_expires_at' => 'datetime',
            'mp_connected_at' => 'datetime',
            'custom_domain_paid_until' => 'datetime',
            'custom_domain_verified_at' => 'datetime',
            'is_active' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Organization $org) {
            $org->uuid ??= (string) Str::uuid();
        });
    }

    public function getRouteKeyName(): string
    {
        return 'slug';
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class)->withPivot('role')->withTimestamps();
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(Campaign::class);
    }

    public function donations(): HasMany
    {
        return $this->hasMany(Donation::class);
    }

    public function platformPayments(): HasMany
    {
        return $this->hasMany(PlatformPayment::class);
    }

    public function hasMercadoPago(): bool
    {
        return filled($this->mp_access_token);
    }

    public function subdomainHost(): string
    {
        return $this->slug.'.'.config('charitybox.base_domain');
    }

    public function publicUrl(): string
    {
        $scheme = config('charitybox.scheme');

        if ($this->customDomainIsLive()) {
            return "{$scheme}://{$this->custom_domain}";
        }

        return "{$scheme}://{$this->subdomainHost()}";
    }

    public function customDomainIsLive(): bool
    {
        return $this->custom_domain
            && $this->custom_domain_status === self::DOMAIN_ACTIVE
            && $this->custom_domain_paid_until?->isFuture();
    }

    public static function isValidSlug(string $slug): bool
    {
        return (bool) preg_match('/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/', $slug)
            && ! in_array($slug, config('charitybox.reserved_slugs'), true);
    }

    public static function uniqueSlugFrom(string $name): string
    {
        $base = Str::slug($name);
        $base = trim(substr($base, 0, 50), '-') ?: 'institucion';
        if (! self::isValidSlug($base)) {
            $base = 'inst-'.$base;
        }

        $slug = $base;
        $i = 2;
        while (self::withTrashed()->where('slug', $slug)->exists()) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }
}
