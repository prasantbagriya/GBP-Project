<?php

namespace Tests\Feature;

use App\Models\ReviewReportItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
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
}
