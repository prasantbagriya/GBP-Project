<?php

namespace Tests\Feature;

use App\Models\ProfileChangeLog;
use App\Models\ReviewReport;
use App\Models\ReviewReportItem;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class DailyGrowthReportTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $this->actingAs($admin);
    }

    public function test_multi_profile_report_requires_authentication(): void
    {
        Auth::logout();
        $response = $this->getJson('/api/gbp/multi-profile-report');
        $response->assertStatus(401)
            ->assertJson([
                'success' => false,
                'authenticated' => false,
            ]);
    }

    public function test_multi_profile_report_serves_cached_data_when_fresh(): void
    {
        $userEmail = 'daily-test@example.com';
        $dummyToken = [
            'access_token' => 'ya29.test-access-token',
            'refresh_token' => '1//test-refresh-token',
            'expires_in' => 3599,
            'created' => time(),
            'user_email' => $userEmail,
        ];
        Cache::forever('gbp_persistent_google_token', $dummyToken);

        $reportKey = 'gbp_multi_report_'.md5($userEmail);
        $savedData = [
            'success' => true,
            'hasReport' => true,
            'userEmail' => $userEmail,
            'generatedAt' => Carbon::now('Asia/Kolkata')->toIso8601String(),
            'locations' => [
                [
                    'id' => 'accounts/123/locations/loc-1',
                    'name' => 'accounts/123/locations/loc-1',
                    'title' => 'Alpha Coaching',
                    'totalReviews' => 150,
                    'beforeTodayReviews' => 148,
                    'todayNewReviews' => 2,
                    'difference' => 2,
                    'averageRating' => 4.8,
                    'repliedCount' => 140,
                    'pendingCount' => 10,
                ],
            ],
            'overall' => [
                'totalProfiles' => 1,
                'totalReviews' => 150,
                'totalTodayNew' => 2,
                'totalPending' => 10,
                'averageRating' => 4.8,
            ],
        ];
        Cache::forever($reportKey, $savedData);

        $response = $this->getJson('/api/gbp/multi-profile-report');
        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'hasReport' => true,
                'cached' => true,
                'overall' => [
                    'totalReviews' => 150,
                    'totalTodayNew' => 2,
                ],
            ]);
    }

    public function test_live_refresh_queries_google_reviews_and_calculates_daily_growth(): void
    {
        $userEmail = 'live-refresh-user@example.com';
        $dummyToken = [
            'access_token' => 'ya29.live-token',
            'refresh_token' => '1//test-refresh-token',
            'expires_in' => 3599,
            'created' => time(),
            'user_email' => $userEmail,
        ];
        Cache::forever('gbp_persistent_google_token', $dummyToken);

        $tz = 'Asia/Kolkata';
        $todayDate = Carbon::now($tz)->toDateString();
        $yesterdayDate = Carbon::now($tz)->subDay()->toDateString();

        $accountKey = 'gbp_locations_'.md5($userEmail);
        $locationName = 'accounts/111/locations/loc-fresh';
        $locIdHash = md5($locationName);

        // Pre-set yesterday closing snapshot of 500 reviews
        Cache::forever("gbp_daily_snap_{$locIdHash}_{$yesterdayDate}", [
            'total' => 500,
            'rating' => 4.7,
            'date' => $yesterdayDate,
        ]);

        Cache::forever($accountKey, [
            [
                'name' => $locationName,
                'v4Name' => $locationName,
                'title' => 'Apex Defence Academy',
                'storeCode' => 'APEX01',
                'address' => 'Station Road, Sikar',
            ],
        ]);

        // Mock Google Business Profile reviews endpoint: returns 503 reviews (3 new today)
        $nowUtc = Carbon::now($tz)->setTimezone('UTC')->toIso8601String();
        Http::fake([
            'https://mybusiness.googleapis.com/v4/accounts/111/locations/loc-fresh/reviews*' => Http::response([
                'totalReviewCount' => 503,
                'averageRating' => 4.8,
                'reviews' => [
                    [
                        'reviewId' => 'rev-today-1',
                        'starRating' => 'FIVE',
                        'comment' => 'Best academy in Sikar!',
                        'createTime' => $nowUtc,
                        'reviewReply' => null,
                    ],
                    [
                        'reviewId' => 'rev-today-2',
                        'starRating' => 'FIVE',
                        'comment' => 'Great discipline and faculty',
                        'createTime' => $nowUtc,
                        'reviewReply' => ['comment' => 'Thank you!'],
                    ],
                    [
                        'reviewId' => 'rev-today-3',
                        'starRating' => 'FOUR',
                        'comment' => 'Good environment',
                        'createTime' => $nowUtc,
                        'reviewReply' => null,
                    ],
                    [
                        'reviewId' => 'rev-old-1',
                        'starRating' => 'FIVE',
                        'comment' => 'Joined last month',
                        'createTime' => Carbon::now($tz)->subDays(3)->toIso8601String(),
                        'reviewReply' => null,
                    ],
                ],
            ], 200),
        ]);

        // Call multi-profile-report with ?refresh=true
        $response = $this->getJson('/api/gbp/multi-profile-report?refresh=true');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'hasReport' => true,
                'cached' => false,
            ]);

        $locations = $response->json('locations');
        $this->assertCount(1, $locations);

        $loc = $locations[0];
        $this->assertEquals('Apex Defence Academy', $loc['title']);
        $this->assertEquals(503, $loc['totalReviews']);
        $this->assertEquals(500, $loc['beforeTodayReviews']); // Baseline from yesterday closing!
        $this->assertEquals(3, $loc['difference']); // Net growth = 503 - 500 = +3!
        $this->assertEquals(3, $loc['todayNewReviews']); // Verified 3 new reviews today!
        $this->assertEquals(4.8, $loc['averageRating']);
        $this->assertEquals(1, $loc['repliedCount']);
        $this->assertEquals(3, $loc['pendingCount']);

        // Check overall summary
        $this->assertEquals(503, $response->json('overall.totalReviews'));
        $this->assertEquals(3, $response->json('overall.totalTodayNew'));
    }

    public function test_midnight_rollover_resets_today_growth_when_no_new_reviews(): void
    {
        $userEmail = 'midnight-rollover@example.com';
        $dummyToken = [
            'access_token' => 'ya29.midnight-token',
            'refresh_token' => '1//test-refresh-token',
            'expires_in' => 3599,
            'created' => time(),
            'user_email' => $userEmail,
        ];
        Cache::forever('gbp_persistent_google_token', $dummyToken);

        $tz = 'Asia/Kolkata';
        $yesterdayDate = Carbon::now($tz)->subDay()->toDateString();

        $accountKey = 'gbp_locations_'.md5($userEmail);
        $locationName = 'accounts/222/locations/loc-midnight';
        $locIdHash = md5($locationName);

        // Yesterday closing total was 620
        Cache::forever("gbp_daily_snap_{$locIdHash}_{$yesterdayDate}", [
            'total' => 620,
            'rating' => 4.9,
            'date' => $yesterdayDate,
        ]);

        Cache::forever($accountKey, [
            [
                'name' => $locationName,
                'v4Name' => $locationName,
                'title' => 'Midnight Rollover Branch',
            ],
        ]);

        // At 12:05 AM, Google still has 620 reviews (0 new reviews today)
        Http::fake([
            'https://mybusiness.googleapis.com/v4/accounts/222/locations/loc-midnight/reviews*' => Http::response([
                'totalReviewCount' => 620,
                'averageRating' => 4.9,
                'reviews' => [
                    [
                        'reviewId' => 'rev-yesterday',
                        'starRating' => 'FIVE',
                        'comment' => 'Left yesterday evening',
                        'createTime' => Carbon::now($tz)->subDays(1)->toIso8601String(),
                    ],
                ],
            ], 200),
        ]);

        $response = $this->getJson('/api/gbp/multi-profile-report?refresh=true');
        $response->assertStatus(200);

        $loc = $response->json('locations.0');
        $this->assertEquals(620, $loc['totalReviews']);
        $this->assertEquals(620, $loc['beforeTodayReviews']); // Baseline equals yesterday closing!
        $this->assertEquals(0, $loc['difference']); // Growth reset to 0 after midnight!
        $this->assertEquals(0, $loc['todayNewReviews']); // 0 new reviews today!
    }

    public function test_self_healing_baseline_corrects_when_reviews_detected_today(): void
    {
        $userEmail = 'self-healing@example.com';
        $dummyToken = [
            'access_token' => 'ya29.heal-token',
            'refresh_token' => '1//test-refresh-token',
            'expires_in' => 3599,
            'created' => time(),
            'user_email' => $userEmail,
        ];
        Cache::forever('gbp_persistent_google_token', $dummyToken);

        $tz = 'Asia/Kolkata';
        $todayDate = Carbon::now($tz)->toDateString();

        $accountKey = 'gbp_locations_'.md5($userEmail);
        $locationName = 'accounts/333/locations/loc-heal';
        $locIdHash = md5($locationName);

        // Suppose day baseline was mistakenly locked at 800 earlier when todayCount was 0
        Cache::forever("gbp_day_baseline_{$locIdHash}_{$todayDate}", 800);

        Cache::forever($accountKey, [
            [
                'name' => $locationName,
                'v4Name' => $locationName,
                'title' => 'Healing Branch',
            ],
        ]);

        // Google reports 800 total reviews, but 5 of them were created today!
        $nowIso = Carbon::now($tz)->toIso8601String();
        $todayReviews = [];
        for ($i = 1; $i <= 5; $i++) {
            $todayReviews[] = [
                'reviewId' => "rev-heal-{$i}",
                'starRating' => 'FIVE',
                'comment' => "Today review {$i}",
                'createTime' => $nowIso,
            ];
        }

        Http::fake([
            'https://mybusiness.googleapis.com/v4/accounts/333/locations/loc-heal/reviews*' => Http::response([
                'totalReviewCount' => 800,
                'averageRating' => 4.6,
                'reviews' => $todayReviews,
            ], 200),
        ]);

        $response = $this->getJson('/api/gbp/multi-profile-report?refresh=true');
        $response->assertStatus(200);

        $loc = $response->json('locations.0');
        $this->assertEquals(800, $loc['totalReviews']);
        $this->assertEquals(795, $loc['beforeTodayReviews']); // Self-healed: 800 - 5 = 795!
        $this->assertEquals(5, $loc['difference']); // Difference is +5!
        $this->assertEquals(5, $loc['todayNewReviews']); // Today new reviews is 5!
    }

    public function test_yesterday_saved_report_rolls_over_to_today_baseline_when_date_changes(): void
    {
        $userEmail = 'yesterday-report-rollover@example.com';
        $dummyToken = [
            'access_token' => 'ya29.rollover-token',
            'refresh_token' => '1//test-refresh-token',
            'expires_in' => 3599,
            'created' => time(),
            'user_email' => $userEmail,
        ];
        Cache::forever('gbp_persistent_google_token', $dummyToken);

        $tz = 'Asia/Kolkata';
        $yesterdayIso = Carbon::now($tz)->subDay()->setTime(21, 30)->toIso8601String();

        $accountKey = 'gbp_locations_'.md5($userEmail);
        $locationName = 'accounts/444/locations/loc-rollover';
        $locIdHash = md5($locationName);

        // Previous report generated yesterday had 420 -> 423 (+3 reviews yesterday)
        $reportKey = 'gbp_multi_report_'.md5($userEmail);
        Cache::forever($reportKey, [
            'success' => true,
            'hasReport' => true,
            'userEmail' => $userEmail,
            'generatedAt' => $yesterdayIso,
            'locations' => [
                [
                    'id' => $locationName,
                    'name' => $locationName,
                    'title' => 'Prince NDA Coaching',
                    'totalReviews' => 423,
                    'beforeTodayReviews' => 420,
                    'todayNewReviews' => 3,
                    'difference' => 3,
                    'averageRating' => 4.6,
                ],
            ],
            'overall' => [
                'totalProfiles' => 1,
                'totalReviews' => 423,
                'totalTodayNew' => 3,
                'averageRating' => 4.6,
            ],
        ]);

        Cache::forever($accountKey, [
            [
                'name' => $locationName,
                'v4Name' => $locationName,
                'title' => 'Prince NDA Coaching',
            ],
        ]);

        // Today on Google, total reviews is still 423 (0 new reviews today so far)
        Http::fake([
            'https://mybusiness.googleapis.com/v4/accounts/444/locations/loc-rollover/reviews*' => Http::response([
                'totalReviewCount' => 423,
                'averageRating' => 4.6,
                'reviews' => [],
            ], 200),
        ]);

        // When refreshing on the new day, it must roll over yesterday's closing 423 as today's opening baseline!
        $response = $this->getJson('/api/gbp/multi-profile-report?refresh=true');
        $response->assertStatus(200);

        $loc = $response->json('locations.0');
        $this->assertEquals(423, $loc['totalReviews']);
        $this->assertEquals(423, $loc['beforeTodayReviews']); // Today's opening baseline is yesterday's closing (423), NOT 420!
        $this->assertEquals(0, $loc['difference']); // Today's growth is 0 (resets for new day!)
        $this->assertEquals(0, $loc['todayNewReviews']); // Today's new reviews is 0!
    }

    public function test_live_refresh_records_timestamped_rating_drop_without_duplicating_and_isolates_recent_changes(): void
    {
        $userEmail = 'rating-drop-test@example.com';
        $tokenPayload = [
            'access_token' => 'ya29.rating-token',
            'refresh_token' => '1//test-refresh',
            'expires_in' => 3599,
            'created' => time(),
            'user_email' => $userEmail,
        ];
        Cache::forever('gbp_persistent_google_token', $tokenPayload);
        Cache::forever('gbp_system_google_token', $tokenPayload);

        $tz = 'Asia/Kolkata';
        $nowIst = Carbon::now($tz);
        $todayDate = $nowIst->hour < 5 ? $nowIst->copy()->subDay()->toDateString() : $nowIst->toDateString();
        $yesterdayDate = Carbon::createFromFormat('Y-m-d', $todayDate, $tz)->subDay()->toDateString();

        $hospLoc = 'accounts/111/locations/hosp-drop';
        $colLoc = 'accounts/111/locations/col-drop';

        Cache::forever('gbp_daily_snap_'.md5($hospLoc)."_{$yesterdayDate}", [
            'total' => 300,
            'rating' => 4.8,
            'date' => $yesterdayDate,
        ]);
        Cache::forever('gbp_daily_snap_'.md5($colLoc)."_{$yesterdayDate}", [
            'total' => 200,
            'rating' => 4.7,
            'date' => $yesterdayDate,
        ]);

        Cache::forever('gbp_locations_'.md5($userEmail), [
            ['name' => $hospLoc, 'v4Name' => $hospLoc, 'title' => 'Prince Hospital, Sikar'],
            ['name' => $colLoc, 'v4Name' => $colLoc, 'title' => 'Prince College, Sikar'],
        ]);

        Http::fake([
            "https://mybusiness.googleapis.com/v4/{$hospLoc}/reviews*" => Http::response([
                'totalReviewCount' => 302,
                'averageRating' => 4.6,
                'reviews' => [],
            ], 200),
            "https://mybusiness.googleapis.com/v4/{$colLoc}/reviews*" => Http::response([
                'totalReviewCount' => 203,
                'averageRating' => 4.8,
                'reviews' => [],
            ], 200),
        ]);

        $firstRes = $this->getJson('/api/gbp/multi-profile-report?refresh=true');
        $firstRes->assertOk();

        $hospItem = collect($firstRes->json('locations'))->firstWhere('id', $hospLoc);
        $colItem = collect($firstRes->json('locations'))->firstWhere('id', $colLoc);

        $this->assertEquals(4.8, $hospItem['beforeTodayRating']);
        $this->assertEquals(-0.2, $hospItem['ratingDifference']);
        $this->assertSame('drop', $hospItem['ratingChangeType']);
        $this->assertNotEmpty($hospItem['ratingChangedAt']);
        $this->assertNotNull($hospItem['lastRatingDrop']);
        $this->assertEquals(4.8, $hospItem['lastRatingDrop']['previousRating']);
        $this->assertEquals(4.6, $hospItem['lastRatingDrop']['newRating']);

        $this->assertEquals(4.7, $colItem['beforeTodayRating']);
        $this->assertEquals(0.1, $colItem['ratingDifference']);
        $this->assertSame('increase', $colItem['ratingChangeType']);

        // Second refresh with same ratings must NOT create duplicate rating_drop / rating_increase rows
        $secondRes = $this->getJson('/api/gbp/multi-profile-report?refresh=true');
        $secondRes->assertOk();

        $this->assertEquals(1, ProfileChangeLog::where('location_name', $hospLoc)->where('change_type', 'rating_drop')->count());
        $this->assertEquals(1, ProfileChangeLog::where('location_name', $colLoc)->where('change_type', 'rating_increase')->count());

        // Hospital member only sees Hospital recentChanges, never College changes
        $hospMember = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Hospital, Sikar',
        ]);
        $memberRes = $this->actingAs($hospMember)->getJson('/api/gbp/multi-profile-report');
        $memberRes->assertOk();
        $recentTitles = collect($memberRes->json('recentChanges'))->pluck('title')->all();
        $this->assertContains('Prince Hospital, Sikar', $recentTitles);
        $this->assertNotContains('Prince College, Sikar', $recentTitles);
    }

    public function test_reviews_sync_does_not_log_false_jump_against_stale_reviews_cache(): void
    {
        $locName = 'accounts/111/locations/floreto-loc';
        $locHash = md5($locName);
        $cleanHash = md5('floreto-loc');

        Cache::forever('gbp_persistent_google_token', [
            'access_token' => 'ya29.sync-token',
            'refresh_token' => '1//sync-refresh',
            'expires_in' => 3599,
            'created' => time(),
            'user_email' => 'admin@example.com',
        ]);
        Cache::forever('gbp_locations_'.md5('admin@example.com'), [
            ['name' => $locName, 'v4Name' => $locName, 'title' => 'Floreto World School, Sikar'],
        ]);

        // Simulate stale per-location review cache showing old 146/4.7 while authoritative snapshot already has 206/4.8
        Cache::forever('gbp_reviews_'.$locHash, [
            'reviews' => [['reviewId' => 'old_1', 'starRating' => 'FIVE', 'createTime' => now()->subDays(30)->toIso8601String()]],
            'totalReviewCount' => 146,
            'averageRating' => 4.7,
            'savedAt' => now()->subDays(5)->toIso8601String(),
        ]);
        Cache::forever('gbp_snap_latest_'.$cleanHash, [
            'total' => 206,
            'rating' => 4.8,
            'date' => now('Asia/Kolkata')->toDateString(),
        ]);

        Http::fake([
            "https://mybusiness.googleapis.com/v4/{$locName}/reviews*" => Http::response([
                'totalReviewCount' => 206,
                'averageRating' => 4.8,
                'reviews' => [],
            ], 200),
        ]);

        $this->getJson('/api/gbp/reviews?locationName='.urlencode($locName).'&refresh=true')
            ->assertOk();

        $this->assertEquals(0, ProfileChangeLog::where('location_name', $locName)->count());
    }

    public function test_custom_range_multi_profile_report_aggregates_deleted_reviews_and_isolates_members(): void
    {
        $ownerEmail = 'admin@example.com';
        $hospId = 'locations/11341061962018922242';
        $sainikId = 'locations/770084762805015815';

        Cache::forever('gbp_persistent_google_token', [
            'access_token' => 'ya29.range-token',
            'user_email' => $ownerEmail,
        ]);
        Cache::forever('gbp_multi_report_'.md5($ownerEmail), [
            'success' => true,
            'hasReport' => true,
            'generatedAt' => Carbon::now('Asia/Kolkata')->toIso8601String(),
            'locations' => [
                ['id' => $hospId, 'name' => $hospId, 'title' => 'Prince Hospital, Sikar', 'averageRating' => 4.6, 'totalReviews' => 210, 'beforeTodayReviews' => 208, 'todayNewReviews' => 2, 'difference' => 2, 'repliedCount' => 200, 'pendingCount' => 10],
                ['id' => $sainikId, 'name' => $sainikId, 'title' => 'Prince Sainik School', 'averageRating' => 4.9, 'totalReviews' => 389, 'beforeTodayReviews' => 386, 'todayNewReviews' => 4, 'difference' => 3, 'repliedCount' => 380, 'pendingCount' => 9],
            ],
        ]);

        foreach (['2026-12-20', '2026-12-21', '2026-12-22'] as $d) {
            $rep = ReviewReport::create([
                'report_date' => $d,
                'user_email' => $ownerEmail,
                'total_profiles' => 2,
                'total_reviews' => 590,
                'total_today_new' => 5,
                'total_pending' => 10,
                'average_rating' => 4.75,
            ]);

            if ($d === '2026-12-20') {
                // Sainik: 380 -> 382 (+3 new, 1 deleted!)
                ReviewReportItem::create(['report_id' => $rep->id, 'report_date' => $d, 'location_name' => $sainikId, 'title' => 'Prince Sainik School', 'before_today_reviews' => 380, 'total_reviews' => 382, 'today_new_reviews' => 3, 'difference' => 2, 'average_rating' => 4.9, 'replied_count' => 375, 'pending_count' => 7]);
                ReviewReportItem::create(['report_id' => $rep->id, 'report_date' => $d, 'location_name' => $hospId, 'title' => 'Prince Hospital, Sikar', 'before_today_reviews' => 200, 'total_reviews' => 202, 'today_new_reviews' => 2, 'difference' => 2, 'average_rating' => 4.6, 'replied_count' => 195, 'pending_count' => 7]);
            } elseif ($d === '2026-12-21') {
                // Sainik: 382 -> 381 (+1 new, 2 deleted!)
                ReviewReportItem::create(['report_id' => $rep->id, 'report_date' => $d, 'location_name' => $sainikId, 'title' => 'Prince Sainik School', 'before_today_reviews' => 382, 'total_reviews' => 381, 'today_new_reviews' => 1, 'difference' => -1, 'average_rating' => 4.8, 'replied_count' => 374, 'pending_count' => 7]);
                ReviewReportItem::create(['report_id' => $rep->id, 'report_date' => $d, 'location_name' => $hospId, 'title' => 'Prince Hospital, Sikar', 'before_today_reviews' => 202, 'total_reviews' => 205, 'today_new_reviews' => 3, 'difference' => 3, 'average_rating' => 4.7, 'replied_count' => 198, 'pending_count' => 7]);
            } else {
                // Sainik: 381 -> 386 (+5 new, 0 deleted)
                ReviewReportItem::create(['report_id' => $rep->id, 'report_date' => $d, 'location_name' => $sainikId, 'title' => 'Prince Sainik School', 'before_today_reviews' => 381, 'total_reviews' => 386, 'today_new_reviews' => 5, 'difference' => 5, 'average_rating' => 4.9, 'replied_count' => 378, 'pending_count' => 8]);
                ReviewReportItem::create(['report_id' => $rep->id, 'report_date' => $d, 'location_name' => $hospId, 'title' => 'Prince Hospital, Sikar', 'before_today_reviews' => 205, 'total_reviews' => 208, 'today_new_reviews' => 4, 'difference' => 3, 'average_rating' => 4.6, 'replied_count' => 200, 'pending_count' => 8]);
            }
        }

        $res = $this->getJson('/api/gbp/multi-profile-report?from=2026-12-20&to=2026-12-22')
            ->assertOk()
            ->assertJsonPath('isCustomRange', true)
            ->assertJsonPath('fromDate', '2026-12-20')
            ->assertJsonPath('toDate', '2026-12-22')
            ->assertJsonPath('rangeDays', 3)
            ->assertJsonPath('overall.totalDeletedReviews', 4);

        $sainik = collect($res->json('locations'))->firstWhere('id', $sainikId);
        $this->assertNotNull($sainik);
        $this->assertSame(380, $sainik['beforeTodayReviews']);
        $this->assertSame(386, $sainik['totalReviews']);
        $this->assertSame(9, $sainik['todayNewReviews']);
        $this->assertSame(3, $sainik['deletedReviews']);
        $this->assertSame(6, $sainik['difference']);
        $this->assertSame(15, $sainik['rangeTarget']);

        $hosp = collect($res->json('locations'))->firstWhere('id', $hospId);
        $this->assertNotNull($hosp);
        $this->assertSame(9, $hosp['todayNewReviews']);
        $this->assertSame(1, $hosp['deletedReviews']);

        // Member strictly sees only assigned profile on custom range
        $hospMember = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Hospital, Sikar',
        ]);
        $memberRes = $this->actingAs($hospMember)
            ->getJson('/api/gbp/multi-profile-report?from=2026-12-20&to=2026-12-22')
            ->assertOk()
            ->assertJsonPath('overall.totalProfiles', 1)
            ->assertJsonPath('overall.totalDeletedReviews', 1);
        $this->assertSame('Prince Hospital, Sikar', $memberRes->json('locations.0.title'));

        // Requesting a past date with no saved report returns hasReport: false instead of today's data
        $this->actingAs(User::factory()->create(['role' => 'admin', 'status' => 'active']))
            ->getJson('/api/gbp/multi-profile-report?date=2025-01-15')
            ->assertOk()
            ->assertJsonPath('hasReport', false)
            ->assertJsonPath('isHistorical', true)
            ->assertJsonPath('locations', []);
    }
}
