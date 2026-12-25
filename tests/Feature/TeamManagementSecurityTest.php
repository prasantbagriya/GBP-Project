<?php

namespace Tests\Feature;

use App\Http\Controllers\GoogleBusinessController;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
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
}
