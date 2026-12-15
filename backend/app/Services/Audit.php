<?php

namespace App\Services;

use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;

class Audit
{
    /** Campos que nunca se guardan en la auditoría. */
    private const REDACT = ['password', 'remember_token', 'mp_access_token', 'mp_refresh_token', 'token'];

    public static function log(string $action, ?Model $subject = null, ?array $before = null, ?array $after = null, ?int $organizationId = null, ?int $userId = null): void
    {
        $request = request();

        AuditLog::create([
            'user_id' => $userId ?? $request?->user()?->id,
            'organization_id' => $organizationId ?? ($subject?->organization_id ?? null),
            'action' => $action,
            'auditable_type' => $subject ? $subject::class : null,
            'auditable_id' => $subject?->getKey(),
            'before' => self::clean($before),
            'after' => self::clean($after),
            'ip_address' => $request?->ip(),
            'user_agent' => substr((string) $request?->userAgent(), 0, 255) ?: null,
        ]);
    }

    private static function clean(?array $data): ?array
    {
        if ($data === null) {
            return null;
        }
        foreach (self::REDACT as $key) {
            if (array_key_exists($key, $data)) {
                $data[$key] = '[redactado]';
            }
        }
        unset($data['updated_at']);

        return $data;
    }
}
