<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateOrganizationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->canIn($this->route('organization'), 'institucion.editar');
    }

    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'min:3', 'max:120'],
            'description' => ['nullable', 'string', 'max:2000'],
            'primary_color' => ['sometimes', 'required', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'contact_email' => ['nullable', 'email:rfc', 'max:190'],
            'website' => ['nullable', 'url:https,http', 'max:255'],
            'thank_you_message' => ['nullable', 'string', 'max:500'],
        ];
    }
}
