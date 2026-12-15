<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

/**
 * Clasificación: Confidencial (datos personales de usuarios del panel).
 */
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = ['name', 'email', 'password'];

    protected $hidden = ['password', 'remember_token', 'is_superadmin'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
            'is_superadmin' => 'boolean',
        ];
    }

    public function organizations(): BelongsToMany
    {
        return $this->belongsToMany(Organization::class)->withPivot('role')->withTimestamps();
    }

    public function roleIn(Organization $organization): ?string
    {
        if ($organization->relationLoaded('members')) {
            return $organization->members->firstWhere('id', $this->id)?->pivot->role;
        }

        return $this->organizations()->whereKey($organization->id)->first()?->pivot->role;
    }

    /** @return list<string> */
    public function permissionsIn(Organization $organization): array
    {
        $role = $this->roleIn($organization);

        return $role ? config("roles.{$role}", []) : [];
    }

    public function canIn(Organization $organization, string $permission): bool
    {
        return in_array($permission, $this->permissionsIn($organization), true);
    }
}
