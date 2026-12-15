<?php

namespace App\Http\Requests;

use App\Services\TenantResolver;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CustomDomainRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->canIn($this->route('organization'), 'dominio.gestionar');
    }

    protected function prepareForValidation(): void
    {
        if ($this->filled('domain')) {
            $this->merge(['domain' => TenantResolver::normalizeDomain((string) $this->input('domain'))]);
        }
    }

    public function rules(): array
    {
        $base = config('charitybox.base_domain');

        return [
            'domain' => ['required', 'string', 'max:253',
                'regex:/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/',
                Rule::unique('organizations', 'custom_domain')->ignore($this->route('organization')->id),
                function (string $attr, mixed $value, Closure $fail) use ($base) {
                    if ($value === $base || str_ends_with((string) $value, '.'.$base)) {
                        $fail('Ese dominio pertenece a la plataforma.');
                    }
                }],
            'return_url' => ['nullable', 'url:https,http', 'max:500'],
        ];
    }
}
