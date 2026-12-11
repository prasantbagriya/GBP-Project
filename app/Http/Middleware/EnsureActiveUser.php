<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnsureActiveUser
{
    /**
     * Enforce account status and credential-change session invalidation on every request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (Auth::check()) {
            /** @var User|null $user */
            $user = Auth::user();
            $freshUser = $user ? User::query()->find($user->getAuthIdentifier()) : null;

            if (! $freshUser || ($freshUser->status ?? 'active') === 'inactive') {
                return $this->forceLogout(
                    $request,
                    'This account has been deactivated. Please contact your administrator.',
                    403
                );
            }

            if ($request->hasSession() && $request->session()->has('auth_pwd_hash')) {
                $sessionPwdHash = (string) $request->session()->get('auth_pwd_hash');
                $currentPwdHash = sha1((string) $freshUser->getAuthPassword());

                if (! hash_equals($sessionPwdHash, $currentPwdHash)) {
                    return $this->forceLogout(
                        $request,
                        'Your session has expired because your password was changed. Please sign in again.',
                        401
                    );
                }
            }

            Auth::setUser($freshUser);
        }

        return $next($request);
    }

    /**
     * Terminate the current session and return an appropriate JSON or redirect response.
     */
    protected function forceLogout(Request $request, string $message, int $status): Response
    {
        Auth::logout();

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        if ($request->is('api/*') || $request->expectsJson()) {
            return response()->json([
                'success' => false,
                'authenticated' => false,
                'message' => $message,
            ], $status);
        }

        return redirect('/login');
    }
}
