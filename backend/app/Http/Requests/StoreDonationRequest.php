<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreDonationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'campaign_id' => ['nullable', 'integer'],
            'amount' => ['required', 'numeric', 'min:'.config('charitybox.donations.min_amount'), 'max:'.config('charitybox.donations.max_amount')],
            'donor_name' => ['nullable', 'string', 'max:120'],
            'donor_email' => ['nullable', 'email:rfc', 'max:190'],
            'message' => ['nullable', 'string', 'max:500'],
            'is_anonymous' => ['boolean'],
            'return_url' => ['nullable', 'url:https,http', 'max:500'],
        ];
    }
}
