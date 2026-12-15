<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * Cobros de la plataforma a las instituciones (dominio personalizado). Clasificación: Interno.
 */
class PlatformPayment extends Model
{
    public const CONCEPT_CUSTOM_DOMAIN = 'custom_domain';

    protected $fillable = ['concept', 'amount', 'currency', 'period_months'];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'paid_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (PlatformPayment $p) {
            $p->uuid ??= (string) Str::uuid();
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }
}
