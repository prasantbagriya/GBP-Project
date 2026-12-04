<?php

namespace Tests\Feature;

use App\Jobs\RunMapsRankScan;
use App\Models\RankBusiness;
use App\Models\RankClient;
use App\Models\RankScan;
use App\Models\User;
use App\Services\DataForSeoMapsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class MapsRankTrackingTest extends TestCase
{
    use RefreshDatabase;

    public function test_unauthenticated_users_cannot_access_rank_tracking_clients(): void
    {
        $this->getJson('/api/maps-rank/clients')->assertUnauthorized();
    }

    public function test_agency_user_can_create_a_client_account(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->postJson('/api/maps-rank/clients', [
            'name' => 'Acme Dental',
            'contact_name' => 'Amit',
            'email' => 'amit@example.com',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.name', 'Acme Dental');

        $this->assertDatabaseHas('rank_clients', [
            'owner_user_id' => $user->id,
            'name' => 'Acme Dental',
        ]);
    }

    public function test_agency_user_cannot_create_a_business_under_another_users_client(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $client = RankClient::create(['owner_user_id' => $otherUser->id, 'name' => 'Private Client']);

        $this->actingAs($owner)->postJson('/api/maps-rank/businesses', [
            'client_id' => $client->id,
            'business_name' => 'Private Business',
            'latitude' => 26.9124,
            'longitude' => 75.7873,
        ])->assertUnprocessable();

        $this->assertDatabaseMissing('rank_businesses', ['business_name' => 'Private Business']);
    }

    public function test_agency_user_cannot_read_another_users_business_scan(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $client = RankClient::create(['owner_user_id' => $otherUser->id, 'name' => 'Other Client']);
        $business = RankBusiness::create([
            'client_id' => $client->id,
            'business_name' => 'Other Business',
            'latitude' => 26.9124,
            'longitude' => 75.7873,
        ]);
        $scan = RankScan::create(['business_id' => $business->id, 'grid_size' => 3, 'grid_spacing_meters' => 500]);

        $this->actingAs($owner)->getJson('/api/maps-rank/scans/'.$scan->id)->assertNotFound();
    }

    public function test_scan_is_queued_for_a_business_owned_by_the_authenticated_user(): void
    {
        Queue::fake();
        $user = User::factory()->create();
        $client = RankClient::create(['owner_user_id' => $user->id, 'name' => 'My Client']);
        $business = RankBusiness::create([
            'client_id' => $client->id,
            'business_name' => 'My Business',
            'google_place_id' => 'place-123',
            'latitude' => 26.9124,
            'longitude' => 75.7873,
        ]);
        $business->keywords()->create(['keyword' => 'dentist near me']);

        $response = $this->actingAs($user)->postJson('/api/maps-rank/businesses/'.$business->id.'/scans', [
            'grid_size' => 3,
            'grid_spacing_meters' => 500,
        ]);

        $response->assertStatus(202)->assertJsonPath('data.status', 'queued');
        Queue::assertPushed(RunMapsRankScan::class);
    }

    public function test_grid_service_builds_nine_and_twenty_five_unique_points_with_center_at_business(): void
    {
        $business = new RankBusiness([
            'latitude' => 26.9124,
            'longitude' => 75.7873,
        ]);
        $service = app(DataForSeoMapsService::class);

        $threeByThree = $service->buildGrid($business, 3, 500);
        $fiveByFive = $service->buildGrid($business, 5, 500);

        $this->assertCount(9, $threeByThree);
        $this->assertCount(25, $fiveByFive);
        $this->assertSame(4, $threeByThree[4]['index']);
        $this->assertEqualsWithDelta(26.9124, $threeByThree[4]['latitude'], 0.000001);
        $this->assertEqualsWithDelta(75.7873, $threeByThree[4]['longitude'], 0.000001);
        $this->assertCount(9, array_unique(array_map(
            fn (array $point): string => $point['latitude'].','.$point['longitude'],
            $threeByThree,
        )));
    }
}
