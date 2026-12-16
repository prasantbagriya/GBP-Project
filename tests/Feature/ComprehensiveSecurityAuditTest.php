<?php

namespace Tests\Feature;

use App\Models\ChatConversation;
use App\Models\ChatWidget;
use App\Models\FacebookPage;
use App\Models\MapRankCampaign;
use App\Models\MapRankScan;
use App\Models\User;
use App\Services\FacebookApiService;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ComprehensiveSecurityAuditTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Auth::logout();
        Cache::flush();
    }

    public function test_unauthenticated_visitors_cannot_access_protected_api_endpoints(): void
    {
        $getEndpoints = [
            '/api/user/status',
            '/api/gbp/auth-url',
            '/api/gbp/locations',
            '/api/gbp/reviews?locationName=locations/123',
            '/api/gbp/posts?locationName=locations/123',
            '/api/gbp/services?locationName=locations/123',
            '/api/gbp/hours?locationName=locations/123',
            '/api/gbp/review-link?locationName=locations/123',
            '/api/gbp/review-targets',
            '/api/gbp/multi-profile-report',
            '/api/gbp/widget/reviews',
            '/api/settings/ai',
            '/api/settings/ai-rules',
            '/api/reviews/ai-sentiment?locationName=locations/123',
            '/api/sync/sheets/info?locationName=locations/123',
            '/api/fb/status',
            '/api/map-rank/campaigns',
            '/api/chat/admin/conversations',
        ];

        foreach ($getEndpoints as $url) {
            $this->getJson($url)->assertStatus(401);
        }

        $postEndpoints = [
            '/api/logout',
            '/api/gbp/exchange-code',
            '/api/gbp/review-targets',
            '/api/gbp/multi-profile-snapshot',
            '/api/gbp/posts/upload-image',
            '/api/gbp/posts/extract-link',
            '/api/gbp/posts/ai-post',
            '/api/settings/ai',
            '/api/settings/ai-rules',
            '/api/reviews/ai-reply',
            '/api/gbp/clear-cache',
        ];

        foreach ($postEndpoints as $url) {
            $this->postJson($url, [])->assertStatus(401);
        }
    }

    public function test_public_pages_and_widget_do_not_leak_profile_counts_or_branch_lists(): void
    {
        Cache::forever('gbp_persistent_google_token', [
            'access_token' => 'ya29.test-token',
            'user_email' => 'owner@example.com',
        ]);
        Cache::forever('gbp_locations_'.md5('owner@example.com'), [
            [
                'name' => 'locations/111',
                'v4Name' => 'accounts/1/locations/111',
                'title' => 'Private Campus Alpha',
            ],
            [
                'name' => 'locations/222',
                'v4Name' => 'accounts/1/locations/222',
                'title' => 'Private Hospital Beta',
            ],
        ]);

        // Public landing page must not reveal branch directory
        $landingRes = $this->get('/');
        $landingRes->assertStatus(200);
        $landingHtml = $landingRes->getContent();
        $this->assertStringNotContainsString('id="branches"', $landingHtml);
        $this->assertStringNotContainsString('Floreto World School', $landingHtml);
        $this->assertStringNotContainsString('Prince Hospital', $landingHtml);

        // Public widget API must fail closed when locationName is missing or guessed via keyword/substring
        $this->getJson('/api/widget/reviews')->assertStatus(404);
        $this->getJson('/api/widget/reviews?locationName=hospital')->assertStatus(404);
        $this->getJson('/api/widget/reviews?locationName=a')->assertStatus(404);
        $this->getJson('/api/widget/reviews?locationName=Beta')->assertStatus(404);

        // Generic /widget/preview without locationName must not expose connected profiles
        $previewRes = $this->get('/widget/preview');
        $previewRes->assertStatus(200);
        $previewHtml = $previewRes->getContent();
        $this->assertStringNotContainsString('Private Campus Alpha', $previewHtml);
        $this->assertStringNotContainsString('Private Hospital Beta', $previewHtml);
    }

    public function test_copy_otp_neutralizes_reflected_xss(): void
    {
        $maliciousOtp = '123456";alert(document.domain);//';
        $maliciousIdentifier = 'test@example.com"><script>alert(1)</script>';

        $res = $this->get('/copy-otp?otp='.urlencode($maliciousOtp).'&identifier='.urlencode($maliciousIdentifier));
        $res->assertStatus(200);

        $html = $res->getContent();
        $this->assertStringNotContainsString('<script>alert(1)</script>', $html);
        $this->assertStringNotContainsString('alert(document.domain)', $html);
        $this->assertStringContainsString('<div class="otp">123456</div>', $html);
    }

    public function test_auth_controller_prevents_wildcard_phone_login_and_unrequested_admin_seeding(): void
    {
        config(['app.admin_initial_password' => null]);

        // Unauthenticated /api/auth/me must not auto-seed an admin with a hardcoded password
        $this->getJson('/api/auth/me')
            ->assertStatus(200)
            ->assertJson(['authenticated' => false]);
        $this->assertEquals(0, User::where('role', 'admin')->count());

        $user = User::factory()->create([
            'email' => 'realstaff@example.com',
            'phone' => '+919876543210',
            'password' => Hash::make('SharedSecret#99'),
            'status' => 'active',
        ]);

        // Non-digit username without @ must not match via LIKE '%'
        $this->postJson('/api/auth/login', [
            'email' => 'non_digit_input',
            'password' => 'SharedSecret#99',
        ])->assertStatus(422);

        $this->assertGuest();

        // Forgot password verify must also reject empty-digit phone LIKE '%'
        $this->postJson('/api/auth/forgot-password/verify-reset', [
            'identifier' => 'abc',
            'otp' => '123456',
            'password' => 'NewPassword123',
        ])->assertStatus(404);
    }

    public function test_members_cannot_invoke_admin_gbp_fb_or_chat_operations_or_forge_oauth_state(): void
    {
        $member = User::factory()->create([
            'role' => 'member',
            'assigned_wing' => 'Prince Hospital',
            'status' => 'active',
        ]);
        $admin = User::factory()->create([
            'role' => 'admin',
            'status' => 'active',
        ]);

        // Member restrictions
        $this->actingAs($member)->getJson('/api/gbp/auth-url')->assertStatus(403);
        $this->actingAs($member)->postJson('/api/gbp/exchange-code', ['code' => 'abc'])->assertStatus(403);
        $this->actingAs($member)->postJson('/api/logout')->assertStatus(403);
        $this->actingAs($member)->postJson('/api/settings/ai', ['enabled' => false])->assertStatus(403);
        $this->actingAs($member)->postJson('/api/settings/ai-rules', ['minStarRating' => 5])->assertStatus(403);
        $this->actingAs($member)->postJson('/api/gbp/clear-cache')->assertStatus(403);
        $this->actingAs($member)->getJson('/api/fb/auth-url')->assertStatus(403);
        $this->actingAs($member)->getJson('/api/chat/admin/analytics')->assertStatus(403);
        $this->actingAs($member)->postJson('/api/chat/admin/canned-responses', [
            'shortcut' => '/hi',
            'title' => 'Hi',
            'content' => 'Hello',
        ])->assertStatus(403);

        // Status hides Google OAuth clientId from non-admin members
        config(['services.google.client_id' => 'secret-client-id']);
        $this->actingAs($member)->getJson('/api/user/status')
            ->assertStatus(200)
            ->assertJson(['clientId' => null]);

        // OAuth callbacks must reject invalid or missing state even when admin is logged in
        $this->actingAs($admin)->get('/auth/callback?code=fake&state=tampered')->assertStatus(403);
        $this->actingAs($admin)->get('/api/fb/callback?code=fake&state=tampered')->assertRedirectContains('status=error');
    }

    public function test_cross_wing_idor_blocked_across_gbp_facebook_maprank_and_chat(): void
    {
        $hospitalMember = User::factory()->create([
            'role' => 'member',
            'assigned_wing' => 'Prince Hospital',
            'status' => 'active',
        ]);
        $otherMember = User::factory()->create([
            'role' => 'member',
            'assigned_wing' => 'PCP Jaipur',
            'status' => 'active',
        ]);

        Cache::forever('gbp_system_google_token', [
            'access_token' => 'ya29.sys',
            'user_email' => 'admin@example.com',
        ]);
        Cache::forever('gbp_locations_'.md5('admin@example.com'), [
            [
                'name' => 'locations/hosp-1',
                'v4Name' => 'accounts/1/locations/hosp-1',
                'title' => 'Prince Hospital',
            ],
            [
                'name' => 'locations/jaipur-1',
                'v4Name' => 'accounts/1/locations/jaipur-1',
                'title' => 'PCP Jaipur',
            ],
        ]);

        // GBP cross-wing blocks
        $this->actingAs($hospitalMember)->getJson('/api/gbp/reviews?locationName=locations/jaipur-1')->assertStatus(403);
        $this->actingAs($hospitalMember)->getJson('/api/gbp/posts?locationName=locations/jaipur-1')->assertStatus(403);
        $this->actingAs($hospitalMember)->getJson('/api/gbp/services?locationName=locations/jaipur-1')->assertStatus(403);
        $this->actingAs($hospitalMember)->getJson('/api/gbp/hours?locationName=locations/jaipur-1')->assertStatus(403);
        $this->actingAs($hospitalMember)->postJson('/api/gbp/review-targets', [
            'week' => '2026-11-02',
            'targets' => ['locations/jaipur-1' => ['dailyTargets' => [5, 5, 5, 5, 5, 5, 5]]],
        ])->assertStatus(403);
        $this->actingAs($hospitalMember)->postJson('/api/gbp/review-link', [
            'locationName' => 'locations/hosp-1',
            'customReviewUrl' => 'javascript:alert(1)',
        ])->assertStatus(422);

        // Facebook cross-wing block
        $jaipurPage = FacebookPage::create([
            'user_id' => $otherMember->id,
            'page_id' => '999000111',
            'name' => 'PCP Jaipur Official',
            'access_token' => 'fb_secret_tok',
        ]);
        $this->actingAs($hospitalMember)->getJson("/api/fb/pages/{$jaipurPage->id}")->assertStatus(403);
        $this->actingAs($hospitalMember)->postJson("/api/fb/pages/{$jaipurPage->id}/posts", ['message' => 'Test'])->assertStatus(403);

        // MapRank cross-wing block
        $campaign = MapRankCampaign::create([
            'user_id' => $otherMember->id,
            'location_name' => 'accounts/1/locations/jaipur-1',
            'business_name' => 'PCP Jaipur',
            'keyword' => 'jee coaching jaipur',
            'center_lat' => 26.9124,
            'center_lng' => 75.7873,
        ]);
        $scan = MapRankScan::create([
            'campaign_id' => $campaign->id,
            'status' => 'completed',
            'grid_size' => 5,
            'radius_km' => 5.0,
        ]);
        $this->actingAs($hospitalMember)->getJson("/api/map-rank/campaigns/{$campaign->uuid}/scans")->assertStatus(403);
        $this->actingAs($hospitalMember)->getJson("/api/map-rank/scans/{$scan->uuid}")->assertStatus(403);
        $this->actingAs($hospitalMember)->getJson('/api/map-rank/profile-analysis?location_name=accounts/1/locations/jaipur-1&business_name=PCP+Jaipur')->assertStatus(403);

        // Chat conversation isolation & public visitor_token enforcement
        $widget = ChatWidget::getDefault();
        $conv = ChatConversation::create([
            'widget_id' => $widget->id,
            'visitor_token' => 'secret-visitor-tok-999',
            'visitor_name' => 'Parent Visitor',
            'assigned_to_user_id' => $otherMember->id,
            'status' => 'active',
        ]);

        // Different member cannot inspect or message conversation assigned to another agent
        $this->actingAs($hospitalMember)->getJson("/api/chat/admin/conversations/{$conv->uuid}")->assertStatus(403);
        $this->actingAs($hospitalMember)->postJson("/api/chat/admin/conversations/{$conv->uuid}/messages", ['content' => 'Hijack'])->assertStatus(403);

        // Assigned agent inspecting details must NOT receive secret visitor_token
        $detailsRes = $this->actingAs($otherMember)->getJson("/api/chat/admin/conversations/{$conv->uuid}");
        $detailsRes->assertStatus(200)->assertJsonMissingPath('conversation.visitor_token');

        // Public endpoints must reject missing/wrong visitor_token
        $this->postJson('/api/chat/public/message', [
            'conversation_uuid' => $conv->uuid,
            'visitor_token' => 'wrong-token',
            'content' => 'Unauthorized write',
        ])->assertStatus(403);
        $this->getJson("/api/chat/public/sync?conversation_uuid={$conv->uuid}&visitor_token=wrong-token")->assertStatus(403);
        $this->postJson('/api/chat/public/feedback', [
            'conversation_uuid' => $conv->uuid,
            'visitor_token' => 'wrong-token',
            'rating' => 1,
        ])->assertStatus(403);
    }

    public function test_audit_hardening_verification_tokens_clear_cache_post_only_and_widget_xss(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $member = User::factory()->create(['role' => 'member', 'assigned_wing' => 'Prince Hospital', 'status' => 'active']);

        // 1. Google Search Console route must reject unconfigured arbitrary tokens (404) and accept configured ones (200)
        config(['services.google.site_verification' => 'T5VaJ-WYl09aUADf0hGF4FmF3rh-wElz2QvzRcZT8rk']);
        $this->get('/google_arbitrary_attacker_token.html')->assertStatus(404);
        $this->get('/googleT5VaJ-WYl09aUADf0hGF4FmF3rh-wElz2QvzRcZT8rk.html')
            ->assertStatus(200)
            ->assertSee('google-site-verification: googleT5VaJ-WYl09aUADf0hGF4FmF3rh-wElz2QvzRcZT8rk.html');

        // 2. /api/gbp/clear-cache must reject state-changing GET requests and accept authenticated Admin POST
        $this->actingAs($admin)->getJson('/api/gbp/clear-cache')->assertStatus(405);
        $this->actingAs($admin)->postJson('/api/gbp/clear-cache')->assertStatus(200);

        // 3. MapRank campaign creation without location_name must still block unauthorized wing names
        $this->actingAs($member)->postJson('/api/map-rank/campaigns', [
            'business_name' => 'PCP Jaipur',
            'keyword' => 'jee coaching',
            'center_lat' => 26.9124,
            'center_lng' => 75.7873,
            'grid_size' => 5,
            'radius_km' => 5,
        ])->assertStatus(403);

        // 4. Chat widget creation must validate brand_color against CSS injection
        $this->actingAs($admin)->postJson('/api/chat/admin/widgets', [
            'name' => 'Malicious',
            'title' => 'Support',
            'brand_color' => '#fff;}body{display:none;}',
        ])->assertStatus(422);

        // 5. Chat widget preview must safely JS-encode page_url backslashes/quotes
        $preview = $this->get('/chat/preview?page_url='.urlencode("https://example.com/?q=test\\';alert(1);//"));
        $preview->assertStatus(200);
        $this->assertStringNotContainsString("var pageUrl = 'https://example.com/?q=test\\';", $preview->getContent());
    }

    public function test_csrf_protection_is_enforced_on_authenticated_api_routes(): void
    {
        $middleware = app(ValidateCsrfToken::class);
        $inExceptMethod = new \ReflectionMethod($middleware, 'inExceptArray');
        $inExceptMethod->setAccessible(true);

        $protectedPaths = [
            '/api/settings/ai',
            '/api/gbp/review-targets',
            '/api/gbp/locations',
            '/api/team/members',
            '/api/fb/status',
            '/api/chat/admin/conversations',
            '/api/map-rank/campaigns',
            '/api/auth/login',
        ];

        foreach ($protectedPaths as $path) {
            $req = Request::create($path, 'POST');
            $this->assertFalse(
                $inExceptMethod->invoke($middleware, $req),
                "Route {$path} must require CSRF validation and not be in global except list."
            );
        }

        $publicChatRequest = Request::create('/api/chat/public/init', 'POST');
        $this->assertTrue($inExceptMethod->invoke($middleware, $publicChatRequest));
    }

    public function test_security_headers_and_widget_settings_sanitization(): void
    {
        $landingRes = $this->get('/');
        $landingRes->assertStatus(200)
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'SAMEORIGIN')
            ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

        // Embeddable widgets remain frameable externally while keeping nosniff header
        $widgetRes = $this->get('/widget/preview');
        $widgetRes->assertStatus(200)
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Content-Security-Policy', 'frame-ancestors *')
            ->assertHeaderMissing('X-Frame-Options');

        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $this->actingAs($admin)->postJson('/api/chat/admin/widget/settings', [
            'title' => 'Support',
            'brand_color' => '#4f46e5;}</style><script>alert(1)</script>',
            'bot_name' => 'Bot',
            'avatar_url' => 'javascript:alert(1)',
            'position' => 'bottom-right',
            'pre_chat_form_enabled' => false,
            'sound_enabled' => true,
            'offline_mode_enabled' => false,
        ])->assertStatus(422);
    }

    public function test_deactivated_user_and_password_change_revoke_existing_sessions_and_lock_bruteforce(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'status' => 'active',
            'password' => Hash::make('StrongAdminPass!99'),
        ]);

        $staff = User::factory()->create([
            'role' => 'member',
            'status' => 'active',
            'assigned_wing' => 'hospital',
            'password' => Hash::make('InitialStaffPass!99'),
            'remember_token' => 'old-remember-token-value-1234567890',
        ]);

        // 1. Staff logs in legitimately
        $this->postJson('/api/auth/login', [
            'email' => $staff->email,
            'password' => 'InitialStaffPass!99',
        ])->assertStatus(200);

        $this->getJson('/api/gbp/review-targets')->assertStatus(200);

        // 2. If staff is deactivated, existing session MUST be revoked on ANY protected endpoint
        $staff->forceFill(['status' => 'inactive'])->save();
        $this->getJson('/api/gbp/review-targets')->assertStatus(403);
        $this->assertGuest();

        // Inactive user cannot reset password even if an OTP was cached prior to deactivation
        Cache::put('pwd_reset_otp_user_'.$staff->id, '654321', now()->addMinutes(10));
        $this->postJson('/api/auth/forgot-password/verify-reset', [
            'identifier' => $staff->email,
            'otp' => '654321',
            'password' => 'HijackedPass!2026',
        ])->assertStatus(403);
        $staff->refresh();
        $this->assertTrue(Hash::check('InitialStaffPass!99', $staff->password));

        // 3. Reactivate staff, log in, then simulate admin resetting password
        $staff->forceFill(['status' => 'active'])->save();
        $this->postJson('/api/auth/login', [
            'email' => $staff->email,
            'password' => 'InitialStaffPass!99',
        ])->assertStatus(200);

        $staff->forceFill([
            'password' => Hash::make('AdminRotatedPass!2026'),
            'remember_token' => 'rotated-token',
        ])->save();

        // Stale session referencing old password hash must be forcibly logged out
        $this->getJson('/api/gbp/review-targets')->assertStatus(401);
        $this->assertGuest();

        // 4. Per-account login brute-force lockout after 8 invalid attempts
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.10']);
        for ($i = 0; $i < 7; $i++) {
            $this->postJson('/api/auth/login', [
                'email' => $admin->email,
                'password' => 'WrongPasswordAttempt'.$i,
            ])->assertStatus(422);
        }

        // Rotate IP to simulate distributed attack — per-account lockout still triggers 429
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.99'])
            ->postJson('/api/auth/login', [
                'email' => $admin->email,
                'password' => 'WrongPasswordAttempt8',
            ])->assertStatus(429);
    }

    public function test_outbound_google_and_meta_api_path_traversal_and_query_injection_are_blocked(): void
    {
        Http::preventStrayRequests();
        Http::fake();

        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        Cache::forever('gbp_system_google_token', [
            'access_token' => 'fake-oauth-access-token',
            'user_email' => 'admin@example.com',
            'expires_in' => 3600,
            'created' => time(),
        ]);

        // Google Sheets ID traversal / query injection
        $this->actingAs($admin)->postJson('/api/sync/sheets', [
            'locationName' => 'accounts/1/locations/2',
            'spreadsheetId' => '../../drive/v3/files?fields=*',
            'data' => [['a', 'b']],
        ])->assertStatus(422);

        $this->actingAs($admin)->postJson('/api/sync/sheets/info', [
            'locationName' => 'accounts/1/locations/2',
            'spreadsheetId' => '../invalid/path#fragment',
        ])->assertStatus(422);

        // Google Review Name path traversal
        $this->actingAs($admin)->postJson('/api/gbp/reviews/reply', [
            'locationName' => 'accounts/1/locations/2',
            'reviewName' => 'accounts/1/locations/2/reviews/../../locations/9/reviews/123',
            'comment' => 'Thank you!',
        ])->assertStatus(422);

        $this->actingAs($admin)->deleteJson('/api/gbp/reviews/reply', [
            'locationName' => 'accounts/1/locations/2',
            'reviewName' => 'accounts/1/locations/2/reviews/abc?alt=json',
        ])->assertStatus(422);

        // Google Post ID path traversal
        $this->actingAs($admin)->postJson('/api/gbp/posts/delete', [
            'locationName' => 'accounts/1/locations/2',
            'postId' => 'accounts/1/locations/2/localPosts/../../locations/9/localPosts/999',
        ])->assertStatus(422);

        $this->actingAs($admin)->postJson('/api/gbp/posts/update', [
            'locationName' => 'accounts/1/locations/2',
            'postId' => 'accounts/1/locations/2/localPosts/123?foo=bar',
            'summary' => 'Update',
        ])->assertStatus(422);

        // Meta Graph API ID validation in FacebookApiService
        $fbService = new FacebookApiService('app-id', 'app-secret');
        foreach (['../me', '123?fields=access_token', '123/feed', '123#frag'] as $maliciousId) {
            try {
                $fbService->deletePost($maliciousId, 'secret-page-token');
                $this->fail("Expected Exception for malicious Graph ID: {$maliciousId}");
            } catch (\Exception $e) {
                $this->assertStringContainsString('Invalid post ID format', $e->getMessage());
            }
        }

        Http::assertNothingSent();
    }

    public function test_upload_post_image_rejects_svg_and_setup_db_requires_authorized_post(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $member = User::factory()->create(['role' => 'member', 'status' => 'active', 'assigned_wing' => 'hospital']);

        // Reject SVG script payloads
        $svgBase64 = 'data:image/svg+xml;base64,'.base64_encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
        $this->actingAs($admin)->postJson('/api/gbp/posts/upload-image', [
            'locationName' => 'accounts/1/locations/2',
            'image' => $svgBase64,
        ])->assertStatus(422);

        // Reject spoofed non-raster payload claiming to be PNG
        $fakePngBase64 = 'data:image/png;base64,'.base64_encode('<?php system($_GET["c"]); ?>');
        $this->actingAs($admin)->postJson('/api/gbp/posts/upload-image', [
            'locationName' => 'accounts/1/locations/2',
            'image' => $fakePngBase64,
        ])->assertStatus(422);

        // Setup DB route must not allow GET and must deny guests / non-admins / weak keys
        Auth::logout();
        $this->getJson('/api/admin/setup-db')->assertStatus(405);
        $this->postJson('/api/admin/setup-db', ['key' => 'short-key'])->assertStatus(403);
        $this->actingAs($member)->postJson('/api/admin/setup-db')->assertStatus(403);

        // Committed SQL dumps/schemas (if present) must not contain hardcoded admin passwords or seeded user rows
        foreach (['mysql_full_schema.sql', 'database.sql', 'mysql_import.sql'] as $sqlFilename) {
            $sqlPath = database_path($sqlFilename);
            if (file_exists($sqlPath)) {
                $schemaSql = (string) file_get_contents($sqlPath);
                $this->assertStringNotContainsString('Admin@123456', $schemaSql);
                $this->assertStringNotContainsString('INSERT IGNORE INTO `users`', $schemaSql);
                $this->assertStringNotContainsString('INSERT INTO `users`', $schemaSql);
            }
        }
    }
}
