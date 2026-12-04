<?php

namespace Tests\Feature;

use App\Models\MapRankCampaign;
use App\Models\MapRankScan;
use App\Models\User;
use App\Services\MapRankScannerService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Process;
use Tests\TestCase;

class MapRankTrackingTest extends TestCase
{
    use RefreshDatabase;

    public function test_unauthenticated_user_cannot_access_map_rank_endpoints(): void
    {
        $this->getJson('/api/map-rank/campaigns')->assertStatus(401);
        $this->postJson('/api/map-rank/campaigns', [])->assertStatus(401);
    }

    public function test_admin_can_create_and_list_map_rank_campaigns(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin);

        $response = $this->postJson('/api/map-rank/campaigns', [
            'location_name' => 'accounts/123/locations/pcp-sikar',
            'business_name' => 'PCP Sikar',
            'keyword' => 'best neet coaching in sikar',
            'center_lat' => 27.6094,
            'center_lng' => 75.1398,
            'grid_size' => 3,
            'radius_km' => 5,
        ]);

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('campaign.business_name', 'PCP Sikar')
            ->assertJsonPath('campaign.grid_size', 3);

        $this->getJson('/api/map-rank/campaigns')
            ->assertOk()
            ->assertJsonCount(1, 'campaigns')
            ->assertJsonPath('campaigns.0.keyword', 'best neet coaching in sikar');
    }

    public function test_geo_grid_coordinate_generator_produces_expected_matrix(): void
    {
        $service = app(MapRankScannerService::class);
        $points3x3 = $service->generateGridCoordinates(27.6094, 75.1398, 3, 5.0);
        $points5x5 = $service->generateGridCoordinates(27.6094, 75.1398, 5, 10.0);

        $this->assertCount(9, $points3x3);
        $this->assertCount(25, $points5x5);
        // Center pin of 3x3 (index 4) must match centerLat, centerLng
        $this->assertEquals(27.6094, $points3x3[4]['lat']);
        $this->assertEquals(75.1398, $points3x3[4]['lng']);
    }

    public function test_scan_runs_python_playwright_scanner_and_stores_grid_points_and_solv(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin);

        $campaign = MapRankCampaign::create([
            'user_id' => $admin->id,
            'business_name' => 'PCP Sikar',
            'keyword' => 'neet coaching sikar',
            'center_lat' => 27.6094,
            'center_lng' => 75.1398,
            'grid_size' => 3,
            'radius_km' => 5.0,
        ]);

        $fakeResults = [];
        $ranks = [1, 2, 3, 4, 1, 5, 8, null, 2];
        $idx = 0;
        for ($r = 0; $r < 3; $r++) {
            for ($c = 0; $c < 3; $c++) {
                $rank = $ranks[$idx++];
                $fakeResults[] = [
                    'row_idx' => $r,
                    'col_idx' => $c,
                    'lat' => 27.6 + ($r * 0.01),
                    'lng' => 75.1 + ($c * 0.01),
                    'rank' => $rank,
                    'matched_title' => $rank ? 'PCP Sikar' : null,
                    'matched_rating' => $rank ? 4.8 : null,
                    'matched_reviews' => $rank ? 1300 : null,
                    'competitors' => [
                        ['rank' => 1, 'title' => 'PCP Sikar', 'rating' => 4.8, 'reviews' => 1300],
                        ['rank' => 2, 'title' => 'Competitor Academy', 'rating' => 4.5, 'reviews' => 400],
                    ],
                ];
            }
        }

        Process::fake([
            '*' => Process::result(output: json_encode(['success' => true, 'results' => $fakeResults])),
        ]);

        $response = $this->postJson("/api/map-rank/campaigns/{$campaign->uuid}/scan");

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('scan.status', 'completed')
            ->assertJsonPath('scan.total_points', 9)
            ->assertJsonPath('scan.completed_points', 9)
            ->assertJsonPath('scan.top3_count', 5);

        $scanUuid = $response->json('scan.uuid');
        $this->getJson("/api/map-rank/scans/{$scanUuid}")
            ->assertOk()
            ->assertJsonCount(9, 'scan.grid_points')
            ->assertJsonPath('scan.grid_points.0.competitors.1.title', 'Competitor Academy');
    }

    public function test_non_admin_member_cannot_create_campaign_for_unassigned_profile(): void
    {
        $member = User::factory()->create([
            'role' => 'member',
            'assigned_wing' => 'Prince Hospital',
        ]);
        $this->actingAs($member);

        $this->postJson('/api/map-rank/campaigns', [
            'location_name' => 'accounts/123/locations/pcp-sikar',
            'business_name' => 'PCP Sikar',
            'keyword' => 'best coaching',
            'center_lat' => 27.6094,
            'center_lng' => 75.1398,
            'grid_size' => 3,
            'radius_km' => 5,
        ])->assertStatus(403);
    }

    public function test_maprank_worker_command_processes_pending_scan(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $campaign = MapRankCampaign::create([
            'user_id' => $admin->id,
            'business_name' => 'PCP Sikar',
            'keyword' => 'jee coaching sikar',
            'center_lat' => 27.6094,
            'center_lng' => 75.1398,
            'grid_size' => 3,
            'radius_km' => 5.0,
        ]);

        $scan = MapRankScan::create([
            'campaign_id' => $campaign->id,
            'triggered_by_user_id' => $admin->id,
            'status' => 'pending',
            'grid_size' => 3,
            'radius_km' => 5.0,
            'total_points' => 9,
            'completed_points' => 0,
        ]);

        $fakeResults = [];
        for ($r = 0; $r < 3; $r++) {
            for ($c = 0; $c < 3; $c++) {
                $fakeResults[] = [
                    'row_idx' => $r,
                    'col_idx' => $c,
                    'lat' => 27.6 + ($r * 0.01),
                    'lng' => 75.1 + ($c * 0.01),
                    'rank' => 1,
                    'matched_title' => 'PCP Sikar',
                    'matched_rating' => 4.8,
                    'matched_reviews' => 1400,
                    'competitors' => [],
                ];
            }
        }

        Process::fake([
            '*' => Process::result(output: json_encode(['success' => true, 'results' => $fakeResults])),
        ]);

        $this->artisan('maprank:worker --once')->assertExitCode(0);

        $this->assertSame('completed', $scan->fresh()->status);
        $this->assertEquals(1.0, $scan->fresh()->avg_rank);
    }

    public function test_profile_analysis_returns_audit_and_improvement_plan(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $this->actingAs($admin);

        MapRankCampaign::create([
            'user_id' => $admin->id,
            'location_name' => 'accounts/112012291859037839600/locations/10293847561029384703',
            'business_name' => 'PCP Sikar (Prime Branch)',
            'keyword' => 'best jee coaching in sikar',
            'center_lat' => 27.623354,
            'center_lng' => 75.164282,
            'grid_size' => 3,
            'radius_km' => 5.0,
        ]);

        $this->getJson('/api/map-rank/profile-analysis?business_name=PCP+Sikar+(Prime+Branch)&location_name=accounts/112012291859037839600/locations/10293847561029384703')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('audit.summary.total_keywords', 1)
            ->assertJsonStructure([
                'audit' => ['summary', 'keyword_performance', 'zone_analysis', 'competitor_benchmark', 'improvement_plan'],
                'gbp_performance' => ['connected', 'keywords', 'metrics'],
            ]);
    }
}
