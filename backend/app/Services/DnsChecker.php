<?php

namespace App\Services;

class DnsChecker
{
    /** ¿El dominio tiene un CNAME hacia el destino de la plataforma? */
    public function pointsTo(string $domain, string $target): bool
    {
        $records = @dns_get_record($domain, DNS_CNAME) ?: [];
        foreach ($records as $r) {
            if (strtolower(rtrim($r['target'] ?? '', '.')) === strtolower($target)) {
                return true;
            }
        }

        return false;
    }
}
