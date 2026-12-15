<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\User;
use App\Services\Audit;
use App\Services\MercadoPago;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use RuntimeException;

/**
 * Callback de "Conectar con MercadoPago". MercadoPago redirige el navegador acá,
 * sin token de sesión: la autenticidad la da el "state" cifrado y de vida corta.
 */
class MercadoPagoOAuthController extends Controller
{
    public static function makeState(Organization $org, User $user): string
    {
        return Crypt::encryptString(json_encode([
            'org' => $org->id,
            'user' => $user->id,
            'exp' => now()->addMinutes(15)->timestamp,
        ]));
    }

    public function callback(Request $request): RedirectResponse
    {
        $front = rtrim(config('charitybox.frontend_url'), '/');
        $data = $request->validate(['code' => ['required', 'string', 'max:255'], 'state' => ['required', 'string', 'max:2000']]);

        try {
            $state = json_decode(Crypt::decryptString($data['state']), true, flags: JSON_THROW_ON_ERROR);
        } catch (DecryptException|\JsonException) {
            return redirect()->away($front.'/panel?mp=error');
        }

        if (($state['exp'] ?? 0) < now()->timestamp) {
            return redirect()->away($front.'/panel?mp=expired');
        }

        $org = Organization::find($state['org'] ?? 0);
        $user = User::find($state['user'] ?? 0);
        if (! $org || ! $user || ! $user->canIn($org, 'mercadopago.gestionar')) {
            return redirect()->away($front.'/panel?mp=error');
        }

        try {
            MercadoPago::storeCredentials($org, MercadoPago::exchangeCode($data['code']));
        } catch (RuntimeException) {
            return redirect()->away($front."/panel/{$org->slug}/mercadopago?mp=error");
        }

        Audit::log('mercadopago.connected', $org, after: ['method' => 'oauth'], organizationId: $org->id, userId: $user->id);

        return redirect()->away($front."/panel/{$org->slug}/mercadopago?mp=ok");
    }
}
