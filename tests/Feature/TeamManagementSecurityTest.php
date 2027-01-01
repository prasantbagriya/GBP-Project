<?php

namespace Tests\Feature;

use App\Http\Controllers\GoogleBusinessController;
use App\Models\ReviewReport;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class TeamManagementSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // Ensure clean session/auth state
        Auth::logout();
    }

    public function test_unauthenticated_user_cannot_access_team_members(): void
    {
        $response = $this->getJson('/api/team/members');
        $response->assertStatus(401);
    }

    public function test_admin_can_view_team_members(): void
    {
        $admin = User::firstOrCreate(
            ['email' => 'testadmin_sec@example.com'],
            ['name' => 'Sec Admin', 'password' => Hash::make('password123'), 'role' => 'admin', 'status' => 'active']
        );

        $response = $this->actingAs($admin)->getJson('/api/team/members');
        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'is_admin' => true,
            ]);
    }

    public function test_regular_member_cannot_add_team_member(): void
    {
        $member = User::firstOrCreate(
            ['email' => 'testmember_sec@example.com'],
            ['name' => 'Sec Member', 'password' => Hash::make('password123'), 'role' => 'member', 'status' => 'active']
        );

        $response = $this->actingAs($member)->postJson('/api/team/members', [
            'name' => 'Hacker User',
            'email' => 'hacker@example.com',
            'password' => 'secret123',
            'role' => 'admin',
        ]);

        $response->assertStatus(403)
            ->assertJson(['error' => 'Unauthorized. Only Admins can add team members.']);
    }

    public function test_admin_cannot_deactivate_themselves(): void
    {
        $admin = User::firstOrCreate(
            ['email' => 'selfadmin_sec@example.com'],
            ['name' => 'Self Admin', 'password' => Hash::make('password123'), 'role' => 'admin', 'status' => 'active']
        );

        $response = $this->actingAs($admin)->putJson("/api/team/members/{$admin->id}", [
            'name' => $admin->name,
            'email' => $admin->email,
            'status' => 'inactive',
        ]);

        $response->assertStatus(422)
            ->assertJson(['error' => 'You cannot deactivate your own admin account.']);
    }

    public function test_unauthenticated_user_cannot_update_team_member(): void
    {
        $member = User::firstOrCreate(
            ['email' => 'victim@example.com'],
            ['name' => 'Victim', 'password' => Hash::make('password123'), 'role' => 'admin', 'status' => 'active']
        );

        $response = $this->putJson("/api/team/members/{$member->id}", [
            'name' => 'Hacked Name',
            'email' => 'victim@example.com',
            'password' => 'newhackedpass123',
        ]);

        $response->assertStatus(401);
    }

    public function test_unauthenticated_user_cannot_delete_team_member(): void
    {
        $member = User::firstOrCreate(
            ['email' => 'victim_del@example.com'],
            ['name' => 'Victim Del', 'password' => Hash::make('password123'), 'role' => 'member', 'status' => 'active']
        );

        $response = $this->deleteJson("/api/team/members/{$member->id}");

        $response->assertStatus(401);
        $this->assertDatabaseHas('users', ['id' => $member->id]);
    }

    public function test_admin_cannot_demote_themselves(): void
    {
        $admin = User::firstOrCreate(
            ['email' => 'demoteadmin_sec@example.com'],
            ['name' => 'Demote Admin', 'password' => Hash::make('password123'), 'role' => 'admin', 'status' => 'active']
        );

        $response = $this->actingAs($admin)->putJson("/api/team/members/{$admin->id}", [
            'name' => $admin->name,
            'email' => $admin->email,
            'role' => 'member',
        ]);

        $response->assertStatus(422)
            ->assertJson(['error' => 'You cannot demote your own admin account.']);
    }

    public function test_backup_command_executes_safely_and_creates_backup_directory(): void
    {
        $exitCode = Artisan::call('gbp:backup', ['--retention' => 7]);
        $this->assertEquals(0, $exitCode);

        $backupDir = storage_path('app/backups');
        $this->assertTrue(File::isDirectory($backupDir), 'Backup directory should be created.');
    }

    public function test_member_strictly_accesses_only_assigned_location_profile(): void
    {
        $member = User::create([
            'name' => 'Vineet Ji',
            'email' => 'vineet_test@princeeduhub.com',
            'password' => Hash::make('password123'),
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Sainik School',
        ]);

        $this->assertTrue($member->canAccessLocation('Prince Sainik School'));
        $this->assertFalse($member->canAccessLocation('Prince Hospital'));
        $this->assertFalse($member->canAccessLocation('Prince Defence Academy'));
        $this->assertFalse($member->canAccessLocation('Prince NDA Academy - NDA (UPSC + SSB)'));
        $this->assertFalse($member->canAccessLocation('Prince Academy of Higher Education'));
    }

    public function test_nda_and_defence_academy_are_strictly_isolated_without_overlap(): void
    {
        $ndaMember = User::create([
            'name' => 'NDA Officer',
            'email' => 'nda_test@princeeduhub.com',
            'password' => Hash::make('password123'),
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince NDA Academy - NDA (UPSC + SSB)',
        ]);

        $defenceMember = User::create([
            'name' => 'Defence Officer',
            'email' => 'defence_test@princeeduhub.com',
            'password' => Hash::make('password123'),
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Defence Academy',
        ]);

        // NDA member can ONLY access NDA, not Defence or General Academy
        $this->assertTrue($ndaMember->canAccessLocation('Prince NDA Academy - NDA (UPSC + SSB)'));
        $this->assertFalse($ndaMember->canAccessLocation('Prince Defence Academy'));
        $this->assertFalse($ndaMember->canAccessLocation('Prince Academy of Higher Education'));

        // Defence member can ONLY access Defence, not NDA or General Academy
        $this->assertTrue($defenceMember->canAccessLocation('Prince Defence Academy'));
        $this->assertFalse($defenceMember->canAccessLocation('Prince NDA Academy - NDA (UPSC + SSB)'));
        $this->assertFalse($defenceMember->canAccessLocation('Prince Academy of Higher Education'));
    }

    public function test_guest_house_wing_matches_without_ghost_fallbacks_when_member_removed(): void
    {
        GoogleBusinessController::clearAssignedDbUsersCache();

        $deepika = User::create([
            'name' => 'Deepika Test',
            'email' => 'deepika_test@princeeduhub.com',
            'phone' => '+91 9123456789',
            'password' => Hash::make('password123'),
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Guest House Sikar by Prince Eduhub',
        ]);

        $this->assertSame('guest_house', User::resolveLocationSlug($deepika->assigned_wing));
        $this->assertTrue($deepika->canAccessLocation('Prince Eduhub Guest House Sikar'));
        $this->assertFalse($deepika->canAccessLocation('Prince Academy of Higher Education'));

        $this->assertSame(['Deepika Test'], GoogleBusinessController::getPermanentAssignedStaff('Prince Eduhub Guest House Sikar'));
        $this->assertSame('+91 91234 56789', GoogleBusinessController::getPermanentStaffPhone('Prince Eduhub Guest House Sikar'));

        // Branches with no assigned active DB user must never return hardcoded ghost names
        $this->assertSame([], GoogleBusinessController::getPermanentAssignedStaff('Prince Lotus Valley - Piprali Road Campus'));
        $this->assertSame('', GoogleBusinessController::getPermanentStaffPhone('Prince Lotus Valley - Piprali Road Campus'));
    }

    public function test_deleting_deactivating_or_unwinging_member_prunes_review_targets_and_reports(): void
    {
        GoogleBusinessController::clearAssignedDbUsersCache();

        $admin = User::factory()->create([
            'role' => 'admin',
            'status' => 'active',
        ]);

        $hospitalMember = User::create([
            'name' => 'Hospital Staff Member',
            'email' => 'hosp_prune@princeeduhub.com',
            'phone' => '+91 9876543210',
            'password' => Hash::make('password123'),
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Hospital, Sikar',
        ]);

        $vineetMember = User::create([
            'name' => 'Vineet Test',
            'email' => 'vineet_prune@princeeduhub.com',
            'phone' => '+91 7976436882',
            'password' => Hash::make('password123'),
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Sainik School',
        ]);

        Cache::forever('gbp_system_google_token', [
            'access_token' => 'ya29.test',
            'user_email' => 'owner@example.com',
        ]);
        Cache::forever('gbp_locations_'.md5('owner@example.com'), [
            ['id' => 'locations/hosp', 'name' => 'locations/hosp', 'v4Name' => 'accounts/1/locations/hosp', 'title' => 'Prince Hospital, Sikar'],
            ['id' => 'locations/sainik', 'name' => 'locations/sainik', 'v4Name' => 'accounts/1/locations/sainik', 'title' => 'Prince Sainik School'],
            ['id' => 'locations/lotus', 'name' => 'locations/lotus', 'v4Name' => 'accounts/1/locations/lotus', 'title' => 'Prince Lotus Valley - Piprali Road Campus'],
        ]);
        Cache::forever('gbp_multi_report_'.md5('owner@example.com'), [
            'success' => true,
            'hasReport' => true,
            'generatedAt' => now('Asia/Kolkata')->toIso8601String(),
            'locations' => [
                [
                    'id' => 'locations/hosp',
                    'name' => 'locations/hosp',
                    'title' => 'Prince Hospital, Sikar',
                    'averageRating' => 4.8,
                    'totalReviews' => 100,
                    'assignedStaff' => ['Hospital Staff Member'],
                    'assignedStaffBracket' => '(Hospital Staff Member)',
                    'assignedStaffPhone' => '+91 98765 43210',
                ],
                [
                    'id' => 'locations/sainik',
                    'name' => 'locations/sainik',
                    'title' => 'Prince Sainik School',
                    'averageRating' => 4.9,
                    'totalReviews' => 200,
                    'assignedStaff' => ['Vineet Test'],
                    'assignedStaffBracket' => '(Vineet Test)',
                    'assignedStaffPhone' => '+91 79764 36882',
                ],
            ],
        ]);

        // Save custom targets including dead ID u_9999 and active members
        $this->actingAs($admin)->postJson('/api/gbp/review-targets', [
            'week' => '2026-12-21',
            'targets' => [
                'locations/hosp' => [
                    'dailyTargets' => [7, 7, 7, 7, 7, 7, 7],
                    'weeklyTarget' => 49,
                    'verifiedReviews' => [0, 0, 0, 0, 0, 0, 0],
                    'isVerified' => [false, false, false, false, false, false, false],
                    'assignedMemberIds' => ['u_'.$hospitalMember->id, 'u_9999', 'rt_stale_1'],
                    'hasCustomAssignment' => true,
                ],
                'locations/sainik' => [
                    'dailyTargets' => [8, 8, 8, 8, 8, 8, 8],
                    'weeklyTarget' => 56,
                    'verifiedReviews' => [0, 0, 0, 0, 0, 0, 0],
                    'isVerified' => [false, false, false, false, false, false, false],
                    'assignedMemberIds' => ['u_'.$vineetMember->id],
                    'hasCustomAssignment' => true,
                ],
            ],
        ])->assertOk()
            ->assertJsonPath('targets.locations/hosp.assignedMemberIds', ['u_'.$hospitalMember->id]);

        // Delete hospital member -> must remove from review targets and multi-profile report
        $this->actingAs($admin)
            ->deleteJson("/api/team/members/{$hospitalMember->id}")
            ->assertOk();

        $targetsRes = $this->actingAs($admin)
            ->getJson('/api/gbp/review-targets?week=2026-12-21')
            ->assertOk()
            ->assertJsonPath('targets.locations/hosp.assignedMemberIds', [])
            ->assertJsonPath('targets.locations/hosp.hasCustomAssignment', false)
            ->assertJsonPath('targets.locations/hosp.dailyTargets', [7, 7, 7, 7, 7, 7, 7])
            ->assertJsonPath('targets.locations/sainik.assignedMemberIds', ['u_'.$vineetMember->id]);

        $this->assertSame([], GoogleBusinessController::getPermanentAssignedStaff('Prince Hospital, Sikar'));

        $reportRes = $this->actingAs($admin)
            ->getJson('/api/gbp/multi-profile-report')
            ->assertOk();
        $hospReportLoc = collect($reportRes->json('locations'))->firstWhere('id', 'locations/hosp');
        $this->assertNotNull($hospReportLoc);
        $this->assertSame([], $hospReportLoc['assignedStaff']);
        $this->assertSame('', $hospReportLoc['assignedStaffBracket']);
        $this->assertSame('', $hospReportLoc['assignedStaffPhone']);

        // Clearing assigned_wing on Vineet must revoke access & remove him from Sainik targets (no name-based fallback)
        $this->actingAs($admin)
            ->putJson("/api/team/members/{$vineetMember->id}", [
                'name' => $vineetMember->name,
                'email' => $vineetMember->email,
                'assigned_wing' => null,
                'role' => 'member',
                'status' => 'active',
            ])->assertOk();

        $vineetMember->refresh();
        $this->assertFalse($vineetMember->canAccessLocation('Prince Sainik School'));
        $this->assertSame([], GoogleBusinessController::getPermanentAssignedStaff('Prince Sainik School'));

        $this->actingAs($admin)
            ->getJson('/api/gbp/review-targets?week=2026-12-21')
            ->assertOk()
            ->assertJsonPath('targets.locations/sainik.assignedMemberIds', [])
            ->assertJsonPath('targets.locations/sainik.hasCustomAssignment', false);
    }

    public function test_all_active_branches_have_unique_slugs_and_no_cross_branch_leaks(): void
    {
        $branches = [
            'locations/11341061962018922242' => 'Prince Hospital, Sikar',
            'locations/4936449928671220296' => 'PCP Sikar (Prime Branch)',
            'locations/4426255069336100181' => 'PCP Sikar (Brainy Campus)',
            'locations/16396170246482017434' => 'Prince NDA Academy, Sikar - UPSC + SSB',
            'locations/15671875627063766406' => 'PCP Sikar - Piprali Road Campus',
            'locations/17374950570907150089' => 'Prince Medical College, Sikar',
            'locations/16932884379223104016' => 'Floreto World School, Sikar',
            'locations/9714646336191520469' => 'Prince College, Sikar',
            'locations/9420334696714184835' => 'Prince Academy of Higher Education',
            'locations/1004355570809401037' => 'Prince Defence Academy',
            'locations/3011805848844019922' => 'Prince Eduhub Guest House Sikar',
            'locations/770084762805015815' => 'Prince Sainik School',
            'locations/1691836438444003476' => 'PCP Jaipur',
            'locations/2367334172282846270' => 'Prince RBSE School - Palwas Road Campus',
            'locations/11667620577807600129' => 'Prince Lotus Valley Academy',
            'locations/10660959594154307661' => 'Prince Lotus Valley - Piprali Road Campus',
            'locations/16452083031700735463' => 'Prince RBSE School - Piprali Road Campus',
            'locations/13734347602897145663' => 'Prince Residential School (RBSE)',
            'locations/12140080583275444266' => 'Prince Lotus Valley School - Palwas Road Campus',
        ];

        $slugs = [];
        foreach ($branches as $id => $title) {
            $slug = User::resolveLocationSlug($title, $id);
            $this->assertNotNull($slug, "Expected canonical slug for {$title}");
            $slugs[$id] = $slug;
        }

        // Every single one of the 19 active branches must map to a distinct slug
        $this->assertCount(19, array_unique(array_values($slugs)));

        $vijay = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'PCP Sikar - Piprali Road Campus',
        ]);
        $this->assertTrue($vijay->canAccessLocation('PCP Sikar - Piprali Road Campus', 'locations/15671875627063766406'));
        $this->assertFalse($vijay->canAccessLocation('Prince RBSE School - Piprali Road Campus', 'locations/16452083031700735463'));
        $this->assertFalse($vijay->canAccessLocation('Prince Lotus Valley - Piprali Road Campus', 'locations/10660959594154307661'));
        $this->assertFalse($vijay->canAccessLocation('PCP Sikar (Prime Branch)', 'locations/4936449928671220296'));
        $this->assertFalse($vijay->canAccessLocation('PCP Sikar (Brainy Campus)', 'locations/4426255069336100181'));

        $santosh = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince RBSE School - Palwas Road Campus',
        ]);
        $this->assertTrue($santosh->canAccessLocation('Prince RBSE School - Palwas Road Campus', 'locations/2367334172282846270'));
        $this->assertFalse($santosh->canAccessLocation('Prince Residential School (RBSE)', 'locations/13734347602897145663'));
        $this->assertFalse($santosh->canAccessLocation('Prince RBSE School - Piprali Road Campus', 'locations/16452083031700735463'));
        $this->assertFalse($santosh->canAccessLocation('Prince Lotus Valley School - Palwas Road Campus', 'locations/12140080583275444266'));

        $lotusPiprali = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Lotus Valley - Piprali Road Campus',
        ]);
        $this->assertTrue($lotusPiprali->canAccessLocation('Prince Lotus Valley - Piprali Road Campus', 'locations/10660959594154307661'));
        $this->assertFalse($lotusPiprali->canAccessLocation('Prince Lotus Valley Academy', 'locations/11667620577807600129'));
        $this->assertFalse($lotusPiprali->canAccessLocation('Prince Lotus Valley School - Palwas Road Campus', 'locations/12140080583275444266'));
        $this->assertFalse($lotusPiprali->canAccessLocation('PCP Sikar - Piprali Road Campus', 'locations/15671875627063766406'));
    }

    public function test_non_admin_report_refresh_does_not_overwrite_shared_global_report_cache(): void
    {
        $ownerEmail = 'owner_isolation@example.com';
        $reportKey = 'gbp_multi_report_'.md5($ownerEmail);
        $today = now('Asia/Kolkata')->toDateString();

        $hospMember = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Hospital, Sikar',
        ]);

        Cache::forever('gbp_system_google_token', [
            'access_token' => 'ya29.isolation-test',
            'user_email' => $ownerEmail,
        ]);

        // Seed existing global 2-profile report, but leave locations cache empty (simulating post-clear-cache state)
        Cache::forever($reportKey, [
            'success' => true,
            'hasReport' => true,
            'generatedAt' => now('Asia/Kolkata')->toIso8601String(),
            'locations' => [
                ['id' => 'locations/11341061962018922242', 'name' => 'locations/11341061962018922242', 'title' => 'Prince Hospital, Sikar', 'averageRating' => 4.5, 'totalReviews' => 200],
                ['id' => 'locations/770084762805015815', 'name' => 'locations/770084762805015815', 'title' => 'Prince Sainik School', 'averageRating' => 4.9, 'totalReviews' => 389],
            ],
            'overall' => [
                'totalProfiles' => 2,
                'totalReviews' => 589,
                'totalTodayNew' => 0,
                'totalPending' => 0,
                'averageRating' => 4.7,
            ],
        ]);
        Cache::forget('gbp_locations_'.md5($ownerEmail));

        Http::fake([
            'https://mybusinessaccountmanagement.googleapis.com/v1/accounts' => Http::response([
                'accounts' => [['name' => 'accounts/111']],
            ]),
            'https://mybusinessbusinessinformation.googleapis.com/v1/accounts/111/locations*' => Http::response([
                'locations' => [
                    ['name' => 'locations/11341061962018922242', 'title' => 'Prince Hospital, Sikar'],
                    ['name' => 'locations/770084762805015815', 'title' => 'Prince Sainik School'],
                ],
            ]),
            'https://mybusiness.googleapis.com/v4/accounts/111/locations/11341061962018922242/reviews*' => Http::response([
                'reviews' => [],
                'averageRating' => 4.6,
                'totalReviewCount' => 201,
            ]),
            '*' => Http::response([], 404),
        ]);

        $res = $this->actingAs($hospMember)
            ->getJson('/api/gbp/multi-profile-report?refresh=true')
            ->assertOk();

        $this->assertCount(1, $res->json('locations'));
        $this->assertSame('Prince Hospital, Sikar', $res->json('locations.0.title'));

        // Shared global cache must still retain BOTH profiles
        $globalCached = Cache::get($reportKey);
        $this->assertIsArray($globalCached);
        $this->assertCount(2, $globalCached['locations']);
        $this->assertSame(2, $globalCached['overall']['totalProfiles']);
        $this->assertSame(0, ReviewReport::where('report_date', $today)->where('user_email', $ownerEmail)->count());
    }

    public function test_carry_forward_does_not_copy_stale_non_custom_assigned_member_ids(): void
    {
        $oldUser = User::factory()->create([
            'name' => 'Vinay ji Kabra Ji (Prince Sainik School)',
            'phone' => '+91 79764 36882',
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince Sainik School',
        ]);
        $ndaUser = User::factory()->create([
            'name' => 'Vinay ji',
            'phone' => '+91 99291 32938',
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'Prince NDA Academy, Sikar - UPSC + SSB',
        ]);

        Cache::forever('gbp_review_targets_2026-12-21', [
            'locations/16396170246482017434' => [
                'weeklyTarget' => 42,
                'dailyTargets' => [6, 6, 6, 6, 6, 6, 6],
                'verifiedReviews' => [5, 5, 5, 5, 5, 5, 5],
                'isVerified' => [true, true, true, true, true, true, true],
                'assignedMemberIds' => ['u_'.$oldUser->id],
                'hasCustomAssignment' => false,
                'memberAssignments' => [],
            ],
            'locations/770084762805015815' => [
                'weeklyTarget' => 35,
                'dailyTargets' => [5, 5, 5, 5, 5, 5, 5],
                'verifiedReviews' => [0, 0, 0, 0, 0, 0, 0],
                'isVerified' => [false, false, false, false, false, false, false],
                'assignedMemberIds' => ['u_'.$ndaUser->id],
                'hasCustomAssignment' => true,
                'memberAssignments' => [],
            ],
        ]);

        $carried = GoogleBusinessController::getTargetsWithCarryForward('2026-12-28', []);

        // Non-custom assignment must NOT carry forward stale wrong member ID
        $this->assertSame([], $carried['locations/16396170246482017434']['assignedMemberIds']);
        $this->assertFalse($carried['locations/16396170246482017434']['hasCustomAssignment']);

        // Explicit custom assignment MUST carry forward cleanly
        $this->assertSame(['u_'.$ndaUser->id], $carried['locations/770084762805015815']['assignedMemberIds']);
        $this->assertTrue($carried['locations/770084762805015815']['hasCustomAssignment']);
    }
}
