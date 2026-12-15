<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CampaignRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = $this->isMethod('post') ? 'alcancias.crear' : 'alcancias.editar';

        return $this->user()->canIn($this->route('organization'), $permission);
    }

    public function rules(): array
    {
        $organization = $this->route('organization');
        $campaign = $this->route('campaign');
        $required = $this->isMethod('post') ? 'required' : 'sometimes';

        return [
            'title' => [$required, 'string', 'min:3', 'max:120'],
            'slug' => ['nullable', 'string', 'max:80', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
                Rule::unique('campaigns', 'slug')->where('organization_id', $organization->id)->ignore($campaign?->id)],
            'description' => ['nullable', 'string', 'max:5000'],
            'goal_amount' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'suggested_amounts' => ['nullable', 'array', 'max:6'],
            'suggested_amounts.*' => ['numeric', 'min:'.config('charitybox.donations.min_amount'), 'max:'.config('charitybox.donations.max_amount')],
            'is_active' => ['boolean'],
            'ends_at' => ['nullable', 'date'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:9999'],
        ];
    }
}
