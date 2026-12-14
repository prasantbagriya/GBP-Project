<?php

namespace App\Http\Controllers;

use App\Models\FcmDeviceToken;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;

class MobilePushController extends Controller
{
    /**
     * Register or refresh an authenticated mobile user's FCM device token.
     */
    public function registerToken(Request $request): JsonResponse
    {
        /** @var User|null $user */
        $user = Auth::user();
        if (! $user) {
            return response()->json(['success' => false, 'error' => 'Unauthenticated.'], 401);
        }

        $validated = $request->validate([
            'token' => ['required', 'string', 'min:20', 'max:512'],
            'platform' => ['nullable', 'string', 'in:android,ios,web'],
            'device_name' => ['nullable', 'string', 'max:255'],
        ]);

        $device = FcmDeviceToken::updateOrCreate(
            ['token' => trim($validated['token'])],
            [
                'user_id' => $user->id,
                'platform' => $validated['platform'] ?? 'android',
                'device_name' => $validated['device_name'] ?? null,
                'is_active' => true,
                'last_used_at' => now(),
            ]
        );

        return response()->json([
            'success' => true,
            'device_id' => $device->id,
            'message' => 'FCM device token registered successfully.',
        ]);
    }

    /**
     * Deactivate an FCM device token (e.g. on mobile logout).
     */
    public function removeToken(Request $request): JsonResponse
    {
        /** @var User|null $user */
        $user = Auth::user();
        if (! $user) {
            return response()->json(['success' => false, 'error' => 'Unauthenticated.'], 401);
        }

        $validated = $request->validate([
            'token' => ['required', 'string', 'max:512'],
        ]);

        FcmDeviceToken::query()
            ->where('token', trim($validated['token']))
            ->where('user_id', $user->id)
            ->update(['is_active' => false]);

        return response()->json([
            'success' => true,
            'message' => 'FCM device token removed.',
        ]);
    }

    /**
     * Admin endpoint to test or manually trigger the daily report push notification.
     */
    public function sendDailyReportNow(Request $request): JsonResponse
    {
        /** @var User|null $user */
        $user = Auth::user();
        if (! $user || ! $user->isAdmin()) {
            return response()->json(['success' => false, 'error' => 'Unauthorized. Admin access required.'], 403);
        }

        $validated = $request->validate([
            'slot' => ['nullable', 'string', 'in:midday,evening,auto'],
            'dry_run' => ['nullable', 'boolean'],
        ]);

        $slot = $validated['slot'] ?? 'auto';
        $dryRun = (bool) ($validated['dry_run'] ?? false);

        $exitCode = Artisan::call('gbp:send-daily-report-notification', [
            '--slot' => $slot,
            '--dry-run' => $dryRun,
        ]);

        return response()->json([
            'success' => $exitCode === 0,
            'slot' => $slot,
            'dry_run' => $dryRun,
            'output' => trim(Artisan::output()),
        ]);
    }
}
