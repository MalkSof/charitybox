<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Una "alcancía" de la institución. Clasificación: Público.
 */
class Campaign extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'title', 'slug', 'description', 'goal_amount', 'suggested_amounts',
        'is_active', 'ends_at', 'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'goal_amount' => 'decimal:2',
            'suggested_amounts' => 'array',
            'is_active' => 'boolean',
            'ends_at' => 'datetime',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function donations(): HasMany
    {
        return $this->hasMany(Donation::class);
    }

    public function isOpen(): bool
    {
        return $this->is_active && (! $this->ends_at || $this->ends_at->isFuture());
    }
}
