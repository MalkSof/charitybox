<?php

namespace App\Http\Requests;

use App\Models\Donation;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class DonationIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = $this->routeIs('*.export') ? 'donaciones.exportar' : 'donaciones.ver';

        return $this->user()->canIn($this->route('organization'), $permission);
    }

    public function rules(): array
    {
        return [
            'status' => ['nullable', Rule::in(Donation::STATUSES)],
            'campaign_id' => ['nullable', 'integer'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'q' => ['nullable', 'string', 'max:100'],
            'sort' => ['nullable', Rule::in(['created_at', 'amount', 'paid_at'])],
            'direction' => ['nullable', Rule::in(['asc', 'desc'])],
        ];
    }
}
