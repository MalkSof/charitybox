<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use LogicException;

/**
 * Registro de auditoría append-only. Clasificación: Interno.
 */
class AuditLog extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = [
        'user_id', 'organization_id', 'action', 'auditable_type', 'auditable_id',
        'before', 'after', 'ip_address', 'user_agent',
    ];

    protected function casts(): array
    {
        return [
            'before' => 'array',
            'after' => 'array',
            'created_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('El log de auditoría no se puede modificar.'));
        static::deleting(fn () => throw new LogicException('El log de auditoría no se puede borrar.'));
    }
}
