<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class MercadoPagoTokenRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->canIn($this->route('organization'), 'mercadopago.gestionar');
    }

    public function rules(): array
    {
        return [
            'access_token' => ['required', 'string', 'max:255', 'regex:/^(APP_USR|TEST)-[A-Za-z0-9-]+$/'],
            'public_key' => ['nullable', 'string', 'max:255', 'regex:/^(APP_USR|TEST)-[A-Za-z0-9-]+$/'],
        ];
    }
}
