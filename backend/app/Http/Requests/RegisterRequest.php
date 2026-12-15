<?php

namespace App\Http\Requests;

use App\Models\Organization;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() === null;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'string', 'email:rfc', 'max:190', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::min(12)->mixedCase()->numbers()],
            'organization_name' => ['required', 'string', 'min:3', 'max:120'],
            'slug' => ['nullable', 'string', 'lowercase', 'max:63', 'unique:organizations,slug', function (string $attr, mixed $value, Closure $fail) {
                if (! Organization::isValidSlug((string) $value)) {
                    $fail('El subdominio solo puede tener letras minúsculas, números y guiones, y no puede ser una palabra reservada.');
                }
            }],
        ];
    }
}
