<?php

namespace Tests\Feature;

use App\Models\ProfileChangeLog;
use App\Models\ReviewReportItem;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DeepAuditReportTest extends TestCase
{
    use RefreshDatabase;

    public function test_deep_report_calculates_deleted_reviews_and_respects_wing_isolation(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'status' => 'active',
        ]);

        $hospitalMember = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Hospital, Sikar',
        ]);

        // Hospital dropped from 100 to 97 (+2 new, so 5 deleted!)
        ReviewReportItem::create([
            'report_date' => '2026-12-14',
            'location_name' => 'accounts/1/locations/hosp',
            'title' => 'Prince Hospital, Sikar',
            'total_reviews' => 97,
            'before_today_reviews' => 100,
            'today_new_reviews' => 2,
            'difference' => -3,
            'average_rating' => 4.6,
        ]);

        // College gained 4 reviews, 0 deleted
        ReviewReportItem::create([
            'report_date' => '2026-12-14',
            'location_name' => 'accounts/1/locations/col',
            'title' => 'Prince College, Sikar',
            'total_reviews' => 204,
            'before_today_reviews' => 200,
            'today_new_reviews' => 4,
            'difference' => 4,
            'average_rating' => 4.8,
        ]);

        DB::table('google_reviews')->insert([
            'review_id' => 'rev_deep_1',
            'location_name' => 'accounts/1/locations/hosp',
            'reviewer_name' => 'Test Patient',
            'star_rating' => 'FIVE',
            'star_number' => 5,
            'comment' => 'Great doctors',
            'create_time' => '2026-12-14 10:00:00',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $adminRes = $this->actingAs($admin)
            ->getJson('/api/gbp/deep-report?from=2026-12-14&to=2026-12-14');

        $adminRes->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('summary.totalProfiles', 2)
            ->assertJsonPath('summary.rangeDeletedReviews', 5)
            ->assertJsonPath('summary.rangeNewReviews', 6)
            ->assertJsonCount(1, 'deletedTimeline')
            ->assertJsonPath('deletedTimeline.0.deletedCount', 5)
            ->assertJsonCount(1, 'reviews');

        // Member should ONLY see Prince Hospital, Sikar
        $memberRes = $this->actingAs($hospitalMember)
            ->getJson('/api/gbp/deep-report?from=2026-12-14&to=2026-12-14');

        $memberRes->assertOk()
            ->assertJsonPath('summary.totalProfiles', 1)
            ->assertJsonPath('profiles.0.title', 'Prince Hospital, Sikar');

        // Single-profile filter must still return reviews even when >250 newer reviews exist for other profiles
        $bulkRows = [];
        for ($i = 0; $i < 260; $i++) {
            $bulkRows[] = [
                'review_id' => 'rev_college_'.$i,
                'location_name' => 'accounts/1/locations/col',
                'reviewer_name' => 'College Student '.$i,
                'star_rating' => 'FIVE',
                'star_number' => 5,
                'comment' => 'Great',
                'create_time' => '2026-12-14 23:00:00',
                'created_at' => now(),
                'updated_at' => now(),
            ];
        }
        DB::table('google_reviews')->insert($bulkRows);

        $filteredHospRes = $this->actingAs($admin)
            ->getJson('/api/gbp/deep-report?from=2026-12-14&to=2026-12-14&location='.urlencode('accounts/1/locations/hosp'));
        $filteredHospRes->assertOk()
            ->assertJsonCount(1, 'reviews')
            ->assertJsonPath('reviews.0.reviewId', 'rev_deep_1');
    }

    public function test_review_targets_post_merges_profiles_and_deep_report_resolves_target_key_variants(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'status' => 'active',
        ]);

        $nowIst = Carbon::now('Asia/Kolkata');
        $businessDate = $nowIst->hour < 5
            ? $nowIst->copy()->subDay()->toDateString()
            : $nowIst->toDateString();
        $businessCarbon = Carbon::createFromFormat('Y-m-d', $businessDate, 'Asia/Kolkata');
        $weekStartStr = $businessCarbon->copy()->startOfWeek(Carbon::MONDAY)->toDateString();
        $todayIdx = ((int) $businessCarbon->dayOfWeekIso) - 1;

        ReviewReportItem::create([
            'report_date' => $businessDate,
            'location_name' => 'accounts/1/locations/hosp',
            'title' => 'Prince Hospital, Sikar',
            'total_reviews' => 110,
            'before_today_reviews' => 105,
            'today_new_reviews' => 5,
            'difference' => 5,
            'average_rating' => 4.8,
        ]);

        $this->actingAs($admin)->postJson('/api/gbp/review-targets', [
            'week' => $weekStartStr,
            'targets' => [
                'locations/hosp' => ['dailyTargets' => [5, 5, 5, 5, 5, 5, 5], 'weeklyTarget' => 35],
                'locations/col' => ['dailyTargets' => [8, 8, 8, 8, 8, 8, 8], 'weeklyTarget' => 56],
            ],
        ])->assertOk();

        // Updating a single profile via partial payload must preserve other existing profiles
        $updatedHospDaily = [5, 5, 5, 5, 5, 5, 5];
        $updatedHospDaily[$todayIdx] = 11;

        $updateRes = $this->actingAs($admin)->postJson('/api/gbp/review-targets', [
            'week' => $weekStartStr,
            'targets' => [
                'locations/hosp' => ['dailyTargets' => $updatedHospDaily, 'weeklyTarget' => array_sum($updatedHospDaily)],
            ],
        ]);

        $updateRes->assertOk()
            ->assertJsonPath("targets.locations/hosp.dailyTargets.{$todayIdx}", 11)
            ->assertJsonPath('targets.locations/col.weeklyTarget', 56);

        $getRes = $this->actingAs($admin)->getJson('/api/gbp/review-targets?week='.$weekStartStr);
        $getRes->assertOk();
        $this->assertStringContainsString('no-store', (string) $getRes->headers->get('Cache-Control'));

        // Deep audit report must match locations/hosp target onto accounts/1/locations/hosp profile
        $deepRes = $this->actingAs($admin)
            ->getJson("/api/gbp/deep-report?from={$businessDate}&to={$businessDate}&location=".urlencode('accounts/1/locations/hosp'));

        $deepRes->assertOk()
            ->assertJsonPath('profiles.0.todayTarget', 11);
    }

    public function test_review_targets_carry_forward_standing_daily_target_into_new_week(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'status' => 'active',
        ]);
        $hospitalMember = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Hospital, Sikar',
        ]);

        // Seed previous week with custom standing targets & staff assignment
        $this->actingAs($admin)->postJson('/api/gbp/review-targets', [
            'week' => '2026-12-14',
            'targets' => [
                'locations/hosp' => [
                    'dailyTargets' => [5, 5, 6, 7, 8, 9, 9],
                    'weeklyTarget' => 49,
                    'verifiedReviews' => [4, 5, 6, 7, 8, 9, 0],
                    'isVerified' => [true, true, true, true, true, true, false],
                    'assignedMemberIds' => ['u_'.$hospitalMember->id],
                    'hasCustomAssignment' => true,
                ],
                'locations/col' => [
                    'dailyTargets' => [4, 4, 4, 4, 6, 6, 6],
                    'weeklyTarget' => 34,
                    'verifiedReviews' => [3, 3, 3, 3, 5, 0, 0],
                    'isVerified' => [true, true, true, true, true, false, false],
                ],
            ],
        ])->assertOk();

        // Request next week with no saved record: must carry forward last daily target (9 & 6), not reset to 5
        $adminNextWeek = $this->actingAs($admin)
            ->getJson('/api/gbp/review-targets?week=2026-12-21');

        $adminNextWeek->assertOk()
            ->assertJsonPath('targets.locations/hosp.dailyTargets', [9, 9, 9, 9, 9, 9, 9])
            ->assertJsonPath('targets.locations/hosp.weeklyTarget', 63)
            ->assertJsonPath('targets.locations/hosp.verifiedReviews', [0, 0, 0, 0, 0, 0, 0])
            ->assertJsonPath('targets.locations/hosp.isVerified', [false, false, false, false, false, false, false])
            ->assertJsonPath('targets.locations/hosp.hasCustomAssignment', true)
            ->assertJsonPath('targets.locations/col.dailyTargets', [6, 6, 6, 6, 6, 6, 6]);

        // Non-admin member must only receive carried-forward target for their assigned location
        Cache::forever('gbp_system_google_token', [
            'access_token' => 'ya29.sys',
            'user_email' => 'admin@example.com',
        ]);
        Cache::forever('gbp_locations_'.md5('admin@example.com'), [
            ['name' => 'locations/hosp', 'v4Name' => 'accounts/1/locations/hosp', 'title' => 'Prince Hospital, Sikar'],
            ['name' => 'locations/col', 'v4Name' => 'accounts/1/locations/col', 'title' => 'Prince College, Sikar'],
        ]);

        $memberNextWeek = $this->actingAs($hospitalMember)
            ->getJson('/api/gbp/review-targets?week=2026-12-21');

        $memberNextWeek->assertOk()
            ->assertJsonPath('targets.locations/hosp.dailyTargets', [9, 9, 9, 9, 9, 9, 9])
            ->assertJsonMissingPath('targets.locations/col');
    }

    public function test_deep_report_tracks_rating_drops_and_change_timeline_with_strict_isolation(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'status' => 'active',
        ]);
        $hospitalMember = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Hospital, Sikar',
        ]);

        // Seed 3 days of Prince Hospital: 4.8 -> 4.6 (drop on Dec 17) -> 4.7 (gain on Dec 18)
        ReviewReportItem::create([
            'report_date' => '2026-12-16',
            'location_name' => 'accounts/1/locations/hosp',
            'title' => 'Prince Hospital, Sikar',
            'total_reviews' => 375,
            'before_today_reviews' => 373,
            'today_new_reviews' => 2,
            'difference' => 2,
            'average_rating' => 4.8,
        ]);
        ReviewReportItem::create([
            'report_date' => '2026-12-17',
            'location_name' => 'accounts/1/locations/hosp',
            'title' => 'Prince Hospital, Sikar',
            'total_reviews' => 377,
            'before_today_reviews' => 375,
            'today_new_reviews' => 2,
            'difference' => 2,
            'average_rating' => 4.6,
        ]);
        ReviewReportItem::create([
            'report_date' => '2026-12-18',
            'location_name' => 'accounts/1/locations/hosp',
            'title' => 'Prince Hospital, Sikar',
            'total_reviews' => 380,
            'before_today_reviews' => 377,
            'today_new_reviews' => 3,
            'difference' => 3,
            'average_rating' => 4.7,
        ]);

        // Seed College rating drop on Dec 18 (should NOT leak to hospitalMember)
        ReviewReportItem::create([
            'report_date' => '2026-12-17',
            'location_name' => 'accounts/1/locations/col',
            'title' => 'Prince College, Sikar',
            'total_reviews' => 210,
            'before_today_reviews' => 209,
            'today_new_reviews' => 1,
            'difference' => 1,
            'average_rating' => 4.9,
        ]);
        ReviewReportItem::create([
            'report_date' => '2026-12-18',
            'location_name' => 'accounts/1/locations/col',
            'title' => 'Prince College, Sikar',
            'total_reviews' => 209,
            'before_today_reviews' => 210,
            'today_new_reviews' => 0,
            'difference' => -1,
            'average_rating' => 4.7,
        ]);

        $adminRes = $this->actingAs($admin)
            ->getJson('/api/gbp/deep-report?from=2026-12-16&to=2026-12-18');

        $adminRes->assertOk()
            ->assertJsonPath('summary.rangeRatingDrops', 2)
            ->assertJsonPath('summary.rangeRatingIncreases', 1)
            ->assertJsonPath('summary.profilesWithRatingDrop', 2)
            ->assertJsonCount(2, 'ratingDropsTimeline')
            ->assertJsonCount(3, 'ratingChangesTimeline');

        // Repeated GET must remain idempotent with zero duplicate ProfileChangeLog entries
        $this->actingAs($admin)
            ->getJson('/api/gbp/deep-report?from=2026-12-16&to=2026-12-18')
            ->assertOk();

        $this->assertEquals(2, ProfileChangeLog::where('change_type', 'rating_drop')->count());
        $this->assertEquals(1, ProfileChangeLog::where('change_type', 'rating_increase')->count());

        $hospProfile = collect($adminRes->json('profiles'))->firstWhere('title', 'Prince Hospital, Sikar');
        $this->assertNotNull($hospProfile);
        $this->assertEquals(-0.1, $hospProfile['ratingChangeInRange']);
        $this->assertEquals(1, $hospProfile['ratingDropCount']);
        $this->assertSame('2026-12-17', $hospProfile['lastRatingDrop']['date']);
        $this->assertEquals(4.8, $hospProfile['lastRatingDrop']['previousRating']);
        $this->assertEquals(4.6, $hospProfile['lastRatingDrop']['newRating']);

        // Member strictly sees only their own wing's rating drops/changes
        $memberRes = $this->actingAs($hospitalMember)
            ->getJson('/api/gbp/deep-report?from=2026-12-16&to=2026-12-18');

        $memberRes->assertOk()
            ->assertJsonPath('summary.totalProfiles', 1)
            ->assertJsonPath('summary.rangeRatingDrops', 1)
            ->assertJsonCount(1, 'ratingDropsTimeline')
            ->assertJsonPath('ratingDropsTimeline.0.title', 'Prince Hospital, Sikar');
    }

    public function test_deep_report_consolidates_legacy_duplicate_keys_without_merging_distinct_lotus_branches(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'status' => 'active',
        ]);

        Cache::forever('gbp_persistent_google_token', [
            'access_token' => 'ya29.consolidate',
            'user_email' => 'owner@example.com',
        ]);
        Cache::forever('gbp_multi_report_'.md5('owner@example.com'), [
            'success' => true,
            'hasReport' => true,
            'generatedAt' => now('Asia/Kolkata')->toIso8601String(),
            'locations' => [
                [
                    'id' => 'locations/3011805848844019922',
                    'name' => 'locations/3011805848844019922',
                    'v4Name' => 'accounts/1/locations/3011805848844019922',
                    'title' => 'Prince Eduhub Guest House Sikar',
                    'averageRating' => 4.9,
                    'totalReviews' => 36,
                    'beforeTodayReviews' => 36,
                    'todayNewReviews' => 0,
                ],
                [
                    'id' => 'locations/10660959594154307661',
                    'name' => 'locations/10660959594154307661',
                    'title' => 'Prince Lotus Valley - Piprali Road Campus',
                    'averageRating' => 4.5,
                    'totalReviews' => 110,
                    'beforeTodayReviews' => 110,
                    'todayNewReviews' => 0,
                ],
                [
                    'id' => 'locations/11667620577807600129',
                    'name' => 'locations/11667620577807600129',
                    'title' => 'Prince Lotus Valley Academy',
                    'averageRating' => 4.7,
                    'totalReviews' => 95,
                    'beforeTodayReviews' => 95,
                    'todayNewReviews' => 0,
                ],
            ],
        ]);

        // Historical row under older Guest House name/location ID should merge into Prince Eduhub Guest House Sikar
        ReviewReportItem::create([
            'report_date' => '2026-12-10',
            'location_name' => 'locations/3030462762187578552',
            'title' => 'Prince Guest House Sikar by Prince Eduhub',
            'total_reviews' => 30,
            'before_today_reviews' => 28,
            'today_new_reviews' => 2,
            'difference' => 2,
            'average_rating' => 4.9,
        ]);

        // Historical row under synthetic ID with exact same Lotus Piprali title should merge cleanly into Piprali (NOT Academy)
        ReviewReportItem::create([
            'report_date' => '2026-12-10',
            'location_name' => 'locations/10293847561029384799',
            'title' => 'Prince Lotus Valley - Piprali Road Campus',
            'total_reviews' => 105,
            'before_today_reviews' => 104,
            'today_new_reviews' => 1,
            'difference' => 1,
            'average_rating' => 4.4,
        ]);

        $res = $this->actingAs($admin)
            ->getJson('/api/gbp/deep-report?from=2026-12-10&to='.now('Asia/Kolkata')->toDateString());

        $res->assertOk()
            ->assertJsonPath('summary.totalProfiles', 3);

        $guestProfile = collect($res->json('profiles'))->firstWhere('id', 'locations/3011805848844019922');
        $this->assertNotNull($guestProfile);
        $this->assertSame(2, $guestProfile['rangeNewReviews']);
        $this->assertSame(2, count($guestProfile['history']));

        $lotusPiprali = collect($res->json('profiles'))->firstWhere('id', 'locations/10660959594154307661');
        $lotusAcademy = collect($res->json('profiles'))->firstWhere('id', 'locations/11667620577807600129');
        $this->assertSame(1, $lotusPiprali['rangeNewReviews']);
        $this->assertSame(0, $lotusAcademy['rangeNewReviews']);
    }

    public function test_review_targets_resolves_past_week_delivery_from_sql_report_items_across_key_formats(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'status' => 'active',
        ]);

        Cache::forever('gbp_persistent_google_token', [
            'access_token' => 'ya29.past-deliv',
            'user_email' => 'owner@example.com',
        ]);
        Cache::forever('gbp_multi_report_'.md5('owner@example.com'), [
            'success' => true,
            'hasReport' => true,
            'generatedAt' => now('Asia/Kolkata')->toIso8601String(),
            'locations' => [
                [
                    'id' => 'locations/4936449928671220296',
                    'name' => 'locations/4936449928671220296',
                    'v4Name' => 'accounts/1/locations/4936449928671220296',
                    'title' => 'PCP Sikar (Prime Branch)',
                    'averageRating' => 4.6,
                    'totalReviews' => 1617,
                    'beforeTodayReviews' => 1616,
                    'todayNewReviews' => 1,
                ],
            ],
        ]);

        // Seed past Saturday (2026-12-26) & Sunday (2026-12-27) in SQL ReviewReportItem with no disk archive
        ReviewReportItem::create([
            'report_date' => '2026-12-26',
            'location_name' => 'accounts/1/locations/4936449928671220296',
            'title' => 'PCP Sikar (Prime Branch)',
            'total_reviews' => 1590,
            'before_today_reviews' => 1584,
            'today_new_reviews' => 6,
            'difference' => 6,
            'average_rating' => 4.6,
        ]);
        ReviewReportItem::create([
            'report_date' => '2026-12-27',
            'location_name' => 'accounts/1/locations/4936449928671220296',
            'title' => 'PCP Sikar (Prime Branch)',
            'total_reviews' => 1616,
            'before_today_reviews' => 1590,
            'today_new_reviews' => 26,
            'difference' => 26,
            'average_rating' => 4.6,
        ]);

        $res = $this->actingAs($admin)
            ->getJson('/api/gbp/review-targets?week=2026-12-21');

        $res->assertOk();
        $delivery = $res->json('weeklyDelivery')['locations/4936449928671220296'] ?? [];
        $this->assertSame(6, $delivery[5] ?? null);
        $this->assertSame(26, $delivery[6] ?? null);
    }
}
