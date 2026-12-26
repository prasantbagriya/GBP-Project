<?php

namespace Tests\Feature;

use App\Models\FcmDeviceToken;
use App\Models\ProfileChangeLog;
use App\Models\ReviewReport;
use App\Models\ReviewReportItem;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class MobilePushNotificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_user_can_register_and_remove_fcm_token(): void
    {
        $user = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
        ]);

        $token = 'fcm_test_token_1234567890_abcdefghijklmnopqrstuvwxyz';

        $registerRes = $this->actingAs($user)
            ->postJson('/api/mobile/fcm-token', [
                'token' => $token,
                'platform' => 'android',
                'device_name' => 'Pixel 8',
            ]);

        $registerRes->assertOk()
            ->assertJson(['success' => true]);

        $this->assertDatabaseHas('fcm_device_tokens', [
            'user_id' => $user->id,
            'token' => $token,
            'platform' => 'android',
            'is_active' => 1,
        ]);

        $removeRes = $this->actingAs($user)
            ->deleteJson('/api/mobile/fcm-token', [
                'token' => $token,
            ]);

        $removeRes->assertOk()
            ->assertJson(['success' => true]);

        $this->assertFalse((bool) FcmDeviceToken::where('token', $token)->first()?->is_active);
    }

    public function test_non_admin_cannot_trigger_manual_daily_report_push(): void
    {
        $member = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
        ]);

        $this->actingAs($member)
            ->postJson('/api/mobile/fcm-send-report', ['slot' => 'midday', 'dry_run' => true])
            ->assertStatus(403);
    }

    public function test_daily_report_notification_command_builds_english_report_for_12pm_and_5pm(): void
    {
        $nowIst = Carbon::now('Asia/Kolkata');
        $businessDate = $nowIst->hour < 5
            ? $nowIst->copy()->subDay()->toDateString()
            : $nowIst->toDateString();

        $report = ReviewReport::create([
            'report_date' => $businessDate,
            'user_email' => 'admin@example.com',
            'total_profiles' => 1,
            'total_reviews' => 105,
            'total_today_new' => 5,
            'average_rating' => 4.7,
        ]);

        ReviewReportItem::create([
            'report_id' => $report->id,
            'report_date' => $businessDate,
            'location_name' => 'accounts/123/locations/456',
            'title' => 'Prince Hospital, Sikar',
            'total_reviews' => 105,
            'before_today_reviews' => 100,
            'today_new_reviews' => 5,
            'difference' => 5,
            'average_rating' => 4.7,
        ]);

        $this->artisan('gbp:send-daily-report-notification --slot=midday --dry-run')
            ->expectsOutputToContain('12:00 PM Daily GBP Report — Share in Group')
            ->expectsOutputToContain('Please share the report in the WhatsApp group')
            ->expectsOutputToContain('Prince Hospital, Sikar')
            ->assertExitCode(0);

        $this->artisan('gbp:send-daily-report-notification --slot=evening --dry-run')
            ->expectsOutputToContain('5:00 PM Daily GBP Report — Share in Group')
            ->expectsOutputToContain('Reminder: Please share the report in the WhatsApp group.')
            ->expectsOutputToContain('New Reviews Today: +5')
            ->assertExitCode(0);

        // When weekly targets are configured, report text reflects exact configured daily target
        $businessCarbon = Carbon::createFromFormat('Y-m-d', $businessDate, 'Asia/Kolkata');
        $weekStartStr = $businessCarbon->copy()->startOfWeek(Carbon::MONDAY)->toDateString();
        $dayIdx = ((int) $businessCarbon->dayOfWeekIso) - 1;
        $dailyTargets = [5, 5, 5, 5, 5, 5, 5];
        $dailyTargets[$dayIdx] = 9;

        Cache::forever('gbp_review_targets_'.$weekStartStr, [
            'locations/456' => [
                'dailyTargets' => $dailyTargets,
                'weeklyTarget' => array_sum($dailyTargets),
            ],
        ]);

        $this->artisan('gbp:send-daily-report-notification --slot=evening --dry-run')
            ->expectsOutputToContain('Target: 9 | Delivered: 5 | ⚠️ Shortfall: 4')
            ->assertExitCode(0);
    }

    public function test_sync_daily_report_command_and_scheduled_idempotency_guard(): void
    {
        $nowIst = Carbon::now('Asia/Kolkata');
        $todayDate = $nowIst->hour < 5
            ? $nowIst->copy()->subDay()->toDateString()
            : $nowIst->toDateString();
        $yesterdayDate = Carbon::createFromFormat('Y-m-d', $todayDate, 'Asia/Kolkata')->subDay()->toDateString();

        $userEmail = 'cron-sync@example.com';
        $locName = 'accounts/999/locations/loc-cron';

        Cache::forever('gbp_system_google_token', [
            'access_token' => 'ya29.cron-token',
            'refresh_token' => '1//cron-refresh',
            'expires_in' => 3599,
            'created' => time(),
            'user_email' => $userEmail,
        ]);
        Cache::forever('gbp_locations_'.md5($userEmail), [
            ['name' => $locName, 'v4Name' => $locName, 'title' => 'Prince Hospital, Sikar'],
        ]);
        Cache::forever('gbp_daily_snap_'.md5($locName)."_{$yesterdayDate}", [
            'total' => 410,
            'rating' => 4.7,
            'date' => $yesterdayDate,
        ]);

        Http::fake([
            "https://mybusiness.googleapis.com/v4/{$locName}/reviews*" => Http::response([
                'totalReviewCount' => 412,
                'averageRating' => 4.6,
                'reviews' => [],
            ], 200),
        ]);

        $this->artisan('gbp:sync-daily-report')
            ->expectsOutputToContain('Synced 1 GBP profiles')
            ->assertExitCode(0);

        $this->assertEquals(1, ProfileChangeLog::where('location_name', $locName)->where('change_type', 'rating_drop')->count());

        // When --scheduled marker exists for today's slot, duplicate cron dispatch within window skips cleanly
        Cache::forever("gbp_fcm_daily_sent_{$todayDate}_midday", $nowIst->toIso8601String());
        $this->artisan('gbp:send-daily-report-notification --slot=midday --scheduled')
            ->expectsOutputToContain('already dispatched')
            ->assertExitCode(0);
    }
}
