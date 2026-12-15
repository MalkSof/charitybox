<?php

namespace App\Services;

use App\Models\Organization;

class TenantResolver
{
    /** Devuelve la institución que corresponde a un host (subdominio o dominio propio). */
    public static function fromHost(string $host): ?Organization
    {
        $host = strtolower(trim(preg_replace('/:\d+$/', '', $host), '.'));
        $base = strtolower(config('charitybox.base_domain'));

        if ($host === '' || $host === $base || $host === 'www.'.$base) {
            return null;
        }

        if (str_ends_with($host, '.'.$base)) {
            $slug = substr($host, 0, -strlen('.'.$base));
            if (str_contains($slug, '.') || ! Organization::isValidSlug($slug)) {
                return null;
            }

            return Organization::where('slug', $slug)->where('is_active', true)->first();
        }

        $org = Organization::where('custom_domain', $host)->where('is_active', true)->first();

        return $org?->customDomainIsLive() ? $org : null;
    }

    public static function normalizeDomain(string $domain): string
    {
        $domain = strtolower(trim($domain));
        $domain = preg_replace('#^https?://#', '', $domain);

        return rtrim(explode('/', $domain)[0], '.');
    }
}
