<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\TenantResolver;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Endpoint "ask" para TLS on-demand (Caddy): responde 200 solo para hosts que
 * pertenecen a una institución activa, así no se emiten certificados para cualquiera.
 */
class DomainCheckController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $domain = (string) $request->query('domain', '');

        return response()->noContent(TenantResolver::fromHost($domain) ? 200 : 404);
    }
}
