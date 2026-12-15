<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * Clasificación: Confidencial (nombre y email del donante). Los datos de pago
 * (tarjeta, cuenta) nunca pasan por CharityBox: los procesa MercadoPago.
 */
class Donation extends Model
{
    use HasFactory;

    public const STATUSES = ['pending', 'approved', 'in_process', 'rejected', 'cancelled', 'refunded', 'charged_back'];

    protected $fillable = [
        'amount', 'currency', 'donor_name', 'donor_email', 'message', 'is_anonymous',
    ];

    protected $hidden = ['id', 'organization_id'];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'is_anonymous' => 'boolean',
            'paid_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Donation $d) {
            $d->uuid ??= (string) Str::uuid();
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }

    public function publicDonorName(): string
    {
        return $this->is_anonymous || blank($this->donor_name) ? 'Anónimo' : $this->donor_name;
    }

    public static function maskEmail(?string $email): ?string
    {
        if (! $email || ! str_contains($email, '@')) {
            return null;
        }
        [$user, $domain] = explode('@', $email, 2);

        return substr($user, 0, 2).str_repeat('•', max(1, strlen($user) - 2)).'@'.$domain;
    }
}
