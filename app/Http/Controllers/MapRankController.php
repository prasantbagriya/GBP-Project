<?php

namespace App\Http\Controllers;

use App\Jobs\RunMapRankScanJob;
use App\Models\MapRankCampaign;
use App\Models\MapRankScan;
use App\Models\User;
use App\Services\MapRankScannerService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;

class MapRankController extends Controller
{
    public function __construct(
        protected MapRankScannerService $scannerService
    ) {}

    /**
     * Determine if the authenticated user may access a campaign.
     */
    protected function canUserAccessCampaign(MapRankCampaign $campaign): bool
    {
        /** @var User|null $user */
        $user = Auth::user();
        if (! $user) {
            return false;
        }

        if ($user->isAdmin() || (int) $campaign->user_id === (int) $user->id) {
            return true;
        }

        return $user->canAccessLocation((string) $campaign->business_name, (string) ($campaign->location_name ?? ''));
    }

    /**
     * Return a 401/403 response if the user cannot access the given campaign.
     */
    protected function authorizeCampaign(MapRankCampaign $campaign): ?JsonResponse
    {
        if (! Auth::check()) {
            return response()->json(['success' => false, 'error' => 'Unauthenticated.'], 401);
        }

        if (! $this->canUserAccessCampaign($campaign)) {
            return response()->json(['success' => false, 'error' => 'Unauthorized access to campaign.'], 403);
        }

        return null;
    }

    /**
     * Authorize access to MapRank endpoints scoped by business_name / location_name.
     */
    protected function authorizeLocationParams(string $businessName, string $locationName): ?JsonResponse
    {
        /** @var User|null $user */
        $user = Auth::user();
        if (! $user) {
            return response()->json(['success' => false, 'error' => 'Unauthenticated.'], 401);
        }

        if ($user->isAdmin()) {
            return null;
        }

        if ($businessName === '' && $locationName === '') {
            return response()->json(['success' => false, 'error' => 'Unauthorized: Profile identifier required.'], 403);
        }

        $titleToCheck = $businessName;
        if ($titleToCheck === '' && $locationName !== '') {
            $titleToCheck = app(GoogleBusinessController::class)->getLocationTitle($locationName) ?: '';
        }

        if (! $user->canAccessLocation($titleToCheck, $locationName !== '' ? $locationName : null)) {
            return response()->json(['success' => false, 'error' => 'Unauthorized access to this profile.'], 403);
        }

        return null;
    }

    /**
     * List all rank tracking campaigns accessible to the authenticated user.
     */
    public function index(): JsonResponse
    {
        /** @var User|null $user */
        $user = Auth::user();

        $campaigns = MapRankCampaign::query()
            ->with(['scans' => fn ($q) => $q->limit(10)])
            ->latest('id')
            ->get()
            ->filter(function (MapRankCampaign $campaign) use ($user): bool {
                if (! $user || $user->isAdmin()) {
                    return true;
                }

                if ($campaign->user_id === $user->id) {
                    return true;
                }

                return $user->canAccessLocation($campaign->business_name, (string) ($campaign->location_name ?? ''));
            })
            ->values();

        return response()->json([
            'success' => true,
            'campaigns' => $campaigns,
        ]);
    }

    /**
     * Create a new Google Maps local rank tracking campaign.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'location_name' => ['nullable', 'string', 'max:255'],
            'business_name' => ['required', 'string', 'max:255'],
            'place_id' => ['nullable', 'string', 'max:255'],
            'keyword' => ['required', 'string', 'max:255'],
            'center_lat' => ['required', 'numeric', 'between:-90,90'],
            'center_lng' => ['required', 'numeric', 'between:-180,180'],
            'grid_size' => ['required', 'integer', 'in:3,5,7'],
            'radius_km' => ['required', 'numeric', 'min:0.5', 'max:50'],
        ]);

        /** @var User|null $user */
        $user = Auth::user();
        if (! $user) {
            return response()->json(['error' => 'Unauthenticated.'], 401);
        }
        if (! $user->isAdmin()) {
            if (! $user->canAccessLocation($validated['business_name'], $validated['location_name'] ?? null)) {
                return response()->json(['error' => 'Unauthorized for this business profile.'], 403);
            }
        }

        $campaign = MapRankCampaign::create([
            'user_id' => Auth::id(),
            'location_name' => $validated['location_name'] ?? null,
            'business_name' => trim($validated['business_name']),
            'place_id' => $validated['place_id'] ?? null,
            'keyword' => trim($validated['keyword']),
            'center_lat' => (float) $validated['center_lat'],
            'center_lng' => (float) $validated['center_lng'],
            'grid_size' => (int) $validated['grid_size'],
            'radius_km' => (float) $validated['radius_km'],
            'status' => 'active',
        ]);

        return response()->json([
            'success' => true,
            'campaign' => $campaign->load('scans'),
        ], 201);
    }

    /**
     * Update a rank tracking campaign's position, grid size, or radius.
     */
    public function update(Request $request, string $uuid): JsonResponse
    {
        $campaign = MapRankCampaign::where('uuid', $uuid)->firstOrFail();

        if ($denied = $this->authorizeCampaign($campaign)) {
            return $denied;
        }

        $validated = $request->validate([
            'business_name' => ['sometimes', 'string', 'max:255'],
            'keyword' => ['sometimes', 'string', 'max:255'],
            'center_lat' => ['required', 'numeric', 'between:-90,90'],
            'center_lng' => ['required', 'numeric', 'between:-180,180'],
            'grid_size' => ['required', 'integer', 'in:3,5,7'],
            'radius_km' => ['required', 'numeric', 'min:0.5', 'max:50'],
        ]);

        $campaign->update([
            'business_name' => isset($validated['business_name']) ? trim($validated['business_name']) : $campaign->business_name,
            'keyword' => isset($validated['keyword']) ? trim($validated['keyword']) : $campaign->keyword,
            'center_lat' => (float) $validated['center_lat'],
            'center_lng' => (float) $validated['center_lng'],
            'grid_size' => (int) $validated['grid_size'],
            'radius_km' => (float) $validated['radius_km'],
        ]);

        return response()->json([
            'success' => true,
            'campaign' => $campaign->fresh(['scans' => fn ($q) => $q->limit(10)]),
        ]);
    }

    /**
     * Delete a rank tracking campaign.
     */
    public function destroy(string $uuid): JsonResponse
    {
        $campaign = MapRankCampaign::where('uuid', $uuid)->firstOrFail();

        /** @var User|null $user */
        $user = Auth::user();
        if ($user && ! $user->isAdmin() && (int) $campaign->user_id !== (int) $user->id) {
            return response()->json(['error' => 'Unauthorized.'], 403);
        }

        $campaign->delete();

        return response()->json([
            'success' => true,
        ]);
    }

    /**
     * Trigger a new geo-grid rank scan for a campaign.
     */
    public function scan(Request $request, string $uuid): JsonResponse
    {
        $campaign = MapRankCampaign::where('uuid', $uuid)->firstOrFail();

        /** @var User|null $user */
        $user = Auth::user();
        if ($user && ! $user->isAdmin() && $campaign->user_id !== $user->id) {
            if (! $user->canAccessLocation($campaign->business_name, (string) ($campaign->location_name ?? ''))) {
                return response()->json(['error' => 'Unauthorized.'], 403);
            }
        }

        $scan = MapRankScan::create([
            'campaign_id' => $campaign->id,
            'triggered_by_user_id' => Auth::id(),
            'status' => 'pending',
            'grid_size' => $campaign->grid_size,
            'radius_km' => $campaign->radius_km,
            'total_points' => $campaign->grid_size * $campaign->grid_size,
            'completed_points' => 0,
        ]);

        if ($request->boolean('async', false)) {
            RunMapRankScanJob::dispatch($scan);

            return response()->json([
                'success' => true,
                'scan' => $scan->fresh(),
            ], 202);
        }

        if (! $this->scannerService->canRunLocally()) {
            return response()->json([
                'success' => true,
                'queued_for_worker' => true,
                'scan' => $scan->fresh(),
                'campaign' => $campaign->fresh(['scans' => fn ($q) => $q->limit(10)]),
            ], 202);
        }

        $completedScan = $this->scannerService->runScan($scan);

        return response()->json([
            'success' => $completedScan->status === 'completed',
            'scan' => $completedScan,
            'campaign' => $campaign->fresh(['scans' => fn ($q) => $q->limit(10)]),
            'error' => $completedScan->error_message,
        ], $completedScan->status === 'failed' ? 422 : 200);
    }

    /**
     * List scan history for a campaign.
     */
    public function scans(string $uuid): JsonResponse
    {
        $campaign = MapRankCampaign::where('uuid', $uuid)->firstOrFail();
        if ($denied = $this->authorizeCampaign($campaign)) {
            return $denied;
        }

        return response()->json([
            'success' => true,
            'scans' => $campaign->scans()->limit(25)->get(),
        ]);
    }

    /**
     * Get full geo-grid heatmap points for a specific scan.
     */
    public function showScan(string $uuid): JsonResponse
    {
        $scan = MapRankScan::where('uuid', $uuid)
            ->with(['campaign', 'gridPoints'])
            ->firstOrFail();

        if (! $scan->campaign) {
            return response()->json(['success' => false, 'error' => 'Campaign not found.'], 404);
        }

        if ($denied = $this->authorizeCampaign($scan->campaign)) {
            return $denied;
        }

        return response()->json([
            'success' => true,
            'scan' => $scan,
        ]);
    }

    /**
     * Analyze a GBP profile: keyword impressions (GBP Performance API when connected),
     * geo-grid visibility, directional weak zones, competitor review gap, and improvement plan.
     */
    public function profileAnalysis(Request $request): JsonResponse
    {
        $locationName = trim((string) $request->query('location_name', ''));
        $businessName = trim((string) $request->query('business_name', ''));
        $period = (string) $request->query('period', '6m');
        if (! in_array($period, ['30d', '90d', '6m', 'custom'], true)) {
            $period = '6m';
        }
        $customStart = $request->query('start_date') ? (string) $request->query('start_date') : null;
        $customEnd = $request->query('end_date') ? (string) $request->query('end_date') : null;
        $knownReviews = $request->query('total_reviews') !== null ? (int) $request->query('total_reviews') : null;
        $knownRating = $request->query('average_rating') !== null ? (float) $request->query('average_rating') : null;

        if ($locationName === '' && $businessName === '') {
            return response()->json([
                'success' => false,
                'error' => 'Either location_name or business_name is required.',
            ], 422);
        }

        if ($denied = $this->authorizeLocationParams($businessName, $locationName)) {
            return $denied;
        }

        $campaigns = MapRankCampaign::query()
            ->with([
                'scans' => fn ($q) => $q->where('status', 'completed')->latest('id')->limit(1),
                'scans.gridPoints',
            ])
            ->get()
            ->filter(function (MapRankCampaign $c) use ($locationName, $businessName): bool {
                if (! $this->canUserAccessCampaign($c)) {
                    return false;
                }
                if ($locationName !== '' && $c->location_name === $locationName) {
                    return true;
                }

                return $businessName !== '' && mb_strtolower(trim($c->business_name)) === mb_strtolower($businessName);
            })
            ->values();

        $gbpPerformance = $this->fetchGbpPerformanceInsights($locationName, $period, $customStart, $customEnd);
        $reviewsInsights = $this->buildReviewsInsights($locationName, $knownReviews, $knownRating);
        $geoAudit = $this->buildGeoGridProfileAudit($campaigns, $businessName, $knownReviews, $knownRating, $gbpPerformance);
        $topRecommendations = $this->buildTopRecommendations($locationName, $reviewsInsights, $gbpPerformance, $geoAudit);

        return response()->json([
            'success' => true,
            'profile' => [
                'business_name' => $businessName !== '' ? $businessName : ($campaigns->first()?->business_name ?? ''),
                'location_name' => $locationName !== '' ? $locationName : null,
            ],
            'gbp_performance' => $gbpPerformance,
            'reviews_insights' => $reviewsInsights,
            'top_recommendations' => $topRecommendations,
            'audit' => $geoAudit,
        ]);
    }

    /**
     * Fetch Search Keyword Impressions & Daily Metrics from Google Business Profile Performance API.
     *
     * @return array<string, mixed>
     */
    protected function fetchGbpPerformanceInsights(string $locationName, string $period = '6m', ?string $customStart = null, ?string $customEnd = null): array
    {
        $maxEnd = Carbon::now()->subDays(2);
        if ($period === 'custom' && $customStart && $customEnd) {
            try {
                $startDate = Carbon::parse($customStart)->startOfDay();
                $endDate = Carbon::parse($customEnd)->startOfDay();
                if ($endDate->gt($maxEnd)) {
                    $endDate = clone $maxEnd;
                }
                if ($startDate->gt($endDate)) {
                    $startDate = (clone $endDate)->subDays(29);
                }
                $periodLabel = $startDate->format('d M Y').' – '.$endDate->format('d M Y');
            } catch (\Throwable $e) {
                $endDate = clone $maxEnd;
                $startDate = (clone $endDate)->subDays(179);
                $periodLabel = $startDate->format('M Y').' – '.$endDate->format('M Y');
            }
        } else {
            $endDate = clone $maxEnd;
            $daysBack = match ($period) {
                '30d' => 29,
                '90d' => 89,
                default => 179,
            };
            $startDate = (clone $endDate)->subDays($daysBack);
            $periodLabel = $startDate->format('M Y').' – '.$endDate->format('M Y');
        }

        $result = [
            'connected' => false,
            'source' => 'none',
            'period' => $period,
            'period_label' => $periodLabel,
            'keywords' => [],
            'metrics' => [
                'desktop_maps_impressions' => 0,
                'mobile_maps_impressions' => 0,
                'desktop_search_impressions' => 0,
                'mobile_search_impressions' => 0,
                'maps_impressions' => 0,
                'search_impressions' => 0,
                'total_impressions' => 0,
                'maps_pct' => 0,
                'search_pct' => 0,
                'desktop_pct' => 0,
                'mobile_pct' => 0,
                'website_clicks' => 0,
                'call_clicks' => 0,
                'direction_requests' => 0,
                'conversations' => 0,
                'bookings' => 0,
                'total_actions' => 0,
                'action_rate_pct' => 0,
            ],
            'note' => null,
        ];

        if ($locationName === '' || ! preg_match('/locations\/(\d+)/', $locationName, $m)) {
            $result['note'] = 'Link a verified Google Business Profile location to pull live Search Keyword Impressions.';

            return $result;
        }

        $locationId = $m[1];

        try {
            /** @var GoogleBusinessController $gbpController */
            $gbpController = app(GoogleBusinessController::class);
            $accessToken = $gbpController->resolveAccessToken();

            if (! $accessToken) {
                $result['note'] = 'Google Business OAuth is not active on this session. Showing Geo-Grid & Competitor analysis.';

                return $result;
            }

            if ($period === 'custom') {
                $maxMonth = Carbon::now()->subMonthNoOverflow();
                $end = (clone $endDate)->startOfMonth();
                if ($end->gt($maxMonth)) {
                    $end = clone $maxMonth;
                }
                $start = (clone $startDate)->startOfMonth();
                if ($start->gt($end)) {
                    $start = clone $end;
                }
            } else {
                $monthsBack = match ($period) {
                    '30d' => 0,
                    '90d' => 2,
                    default => 5,
                };
                $end = Carbon::now()->subMonthNoOverflow();
                $start = (clone $end)->subMonthsNoOverflow($monthsBack);
            }

            $keywords = [];
            $kwPageToken = null;
            $kwPage = 0;

            do {
                $kwParams = [
                    'monthlyRange.startMonth.year' => $start->year,
                    'monthlyRange.startMonth.month' => $start->month,
                    'monthlyRange.endMonth.year' => $end->year,
                    'monthlyRange.endMonth.month' => $end->month,
                    'pageSize' => 100,
                ];
                if ($kwPageToken) {
                    $kwParams['pageToken'] = $kwPageToken;
                }

                $kwResponse = Http::withToken($accessToken)
                    ->timeout(8)
                    ->get("https://businessprofileperformance.googleapis.com/v1/locations/{$locationId}/searchkeywords/impressions/monthly", $kwParams);

                if (! $kwResponse->successful()) {
                    if ($kwPage === 0) {
                        $kwErr = $kwResponse->json('error.message') ?? ('HTTP '.$kwResponse->status());
                        $result['note'] = "GBP Performance Keywords API ({$kwErr}).";
                    }
                    break;
                }

                $result['connected'] = true;
                $result['source'] = 'gbp_performance_api';
                foreach ($kwResponse->json('searchKeywordsCounts', []) as $row) {
                    $kw = (string) ($row['searchKeyword'] ?? '');
                    if ($kw === '') {
                        continue;
                    }
                    $val = $row['insightsValue']['value'] ?? null;
                    $threshold = $row['insightsValue']['threshold'] ?? null;
                    $impressions = $val !== null ? (int) $val : ($threshold !== null ? (int) $threshold : 0);
                    $keywords[] = [
                        'keyword' => $kw,
                        'impressions' => $impressions,
                        'is_threshold' => $val === null && $threshold !== null,
                    ];
                }

                $kwPageToken = $kwResponse->json('nextPageToken');
                $kwPage++;
            } while (! empty($kwPageToken) && $kwPage < 50);

            if (! empty($keywords)) {
                usort($keywords, fn (array $a, array $b): int => $b['impressions'] <=> $a['impressions']);
                $result['total_keywords_count'] = count($keywords);
                $result['keywords'] = $keywords;
            }

            $dailyMetrics = [
                'BUSINESS_IMPRESSIONS_DESKTOP_MAPS',
                'BUSINESS_IMPRESSIONS_MOBILE_MAPS',
                'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH',
                'BUSINESS_IMPRESSIONS_MOBILE_SEARCH',
                'WEBSITE_CLICKS',
                'CALL_CLICKS',
                'BUSINESS_DIRECTION_REQUESTS',
                'BUSINESS_CONVERSATIONS',
                'BUSINESS_BOOKINGS',
            ];
            $queryParts = array_map(fn (string $metric): string => 'dailyMetrics='.urlencode($metric), $dailyMetrics);
            $queryParts[] = 'dailyRange.startDate.year='.$startDate->year;
            $queryParts[] = 'dailyRange.startDate.month='.$startDate->month;
            $queryParts[] = 'dailyRange.startDate.day='.$startDate->day;
            $queryParts[] = 'dailyRange.endDate.year='.$endDate->year;
            $queryParts[] = 'dailyRange.endDate.month='.$endDate->month;
            $queryParts[] = 'dailyRange.endDate.day='.$endDate->day;

            $metricsUrl = "https://businessprofileperformance.googleapis.com/v1/locations/{$locationId}:fetchMultiDailyMetricsTimeSeries?".implode('&', $queryParts);

            $metricsResponse = Http::withToken($accessToken)
                ->timeout(8)
                ->get($metricsUrl);

            if (! $metricsResponse->successful() && empty($result['note'])) {
                $mErr = $metricsResponse->json('error.message') ?? ('HTTP '.$metricsResponse->status());
                $result['note'] = "GBP Performance Metrics API ({$mErr}).";
            }

            if ($metricsResponse->successful()) {
                $result['connected'] = true;
                $result['source'] = 'gbp_performance_api';
                $sums = [
                    'BUSINESS_IMPRESSIONS_DESKTOP_MAPS' => 0,
                    'BUSINESS_IMPRESSIONS_MOBILE_MAPS' => 0,
                    'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH' => 0,
                    'BUSINESS_IMPRESSIONS_MOBILE_SEARCH' => 0,
                    'WEBSITE_CLICKS' => 0,
                    'CALL_CLICKS' => 0,
                    'BUSINESS_DIRECTION_REQUESTS' => 0,
                    'BUSINESS_CONVERSATIONS' => 0,
                    'BUSINESS_BOOKINGS' => 0,
                ];

                foreach ($metricsResponse->json('multiDailyMetricTimeSeries', []) as $series) {
                    foreach ($series['dailyMetricTimeSeries'] ?? [] as $item) {
                        $metricName = $item['dailyMetric'] ?? '';
                        if (! array_key_exists($metricName, $sums)) {
                            continue;
                        }
                        foreach ($item['timeSeries']['datedValues'] ?? [] as $dv) {
                            $sums[$metricName] += (int) ($dv['value'] ?? 0);
                        }
                    }
                }

                $mapsImp = $sums['BUSINESS_IMPRESSIONS_DESKTOP_MAPS'] + $sums['BUSINESS_IMPRESSIONS_MOBILE_MAPS'];
                $searchImp = $sums['BUSINESS_IMPRESSIONS_DESKTOP_SEARCH'] + $sums['BUSINESS_IMPRESSIONS_MOBILE_SEARCH'];
                $desktopImp = $sums['BUSINESS_IMPRESSIONS_DESKTOP_MAPS'] + $sums['BUSINESS_IMPRESSIONS_DESKTOP_SEARCH'];
                $mobileImp = $sums['BUSINESS_IMPRESSIONS_MOBILE_MAPS'] + $sums['BUSINESS_IMPRESSIONS_MOBILE_SEARCH'];
                $totalImp = $mapsImp + $searchImp;
                $totalActions = $sums['WEBSITE_CLICKS']
                    + $sums['CALL_CLICKS']
                    + $sums['BUSINESS_DIRECTION_REQUESTS']
                    + $sums['BUSINESS_CONVERSATIONS']
                    + $sums['BUSINESS_BOOKINGS'];

                // Fetch previous year same-period impressions for YoY Audience growth %
                $prevStart = (clone $startDate)->subYear();
                $prevEnd = (clone $endDate)->subYear();
                $prevMetrics = [
                    'BUSINESS_IMPRESSIONS_DESKTOP_MAPS',
                    'BUSINESS_IMPRESSIONS_MOBILE_MAPS',
                    'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH',
                    'BUSINESS_IMPRESSIONS_MOBILE_SEARCH',
                ];
                $prevParts = array_map(fn (string $metric): string => 'dailyMetrics='.urlencode($metric), $prevMetrics);
                $prevParts[] = 'dailyRange.startDate.year='.$prevStart->year;
                $prevParts[] = 'dailyRange.startDate.month='.$prevStart->month;
                $prevParts[] = 'dailyRange.startDate.day='.$prevStart->day;
                $prevParts[] = 'dailyRange.endDate.year='.$prevEnd->year;
                $prevParts[] = 'dailyRange.endDate.month='.$prevEnd->month;
                $prevParts[] = 'dailyRange.endDate.day='.$prevEnd->day;

                $prevImpTotal = null;
                $yoyGrowthPct = null;
                try {
                    $prevRes = Http::withToken($accessToken)
                        ->timeout(6)
                        ->get("https://businessprofileperformance.googleapis.com/v1/locations/{$locationId}:fetchMultiDailyMetricsTimeSeries?".implode('&', $prevParts));
                    if ($prevRes->successful()) {
                        $prevImpTotal = 0;
                        foreach ($prevRes->json('multiDailyMetricTimeSeries', []) as $series) {
                            foreach ($series['dailyMetricTimeSeries'] ?? [] as $item) {
                                foreach ($item['timeSeries']['datedValues'] ?? [] as $dv) {
                                    $prevImpTotal += (int) ($dv['value'] ?? 0);
                                }
                            }
                        }
                        if ($prevImpTotal > 0) {
                            $yoyGrowthPct = round((($totalImp - $prevImpTotal) / $prevImpTotal) * 100, 1);
                        }
                    }
                } catch (\Throwable $e) {
                }

                $result['metrics'] = [
                    'desktop_maps_impressions' => $sums['BUSINESS_IMPRESSIONS_DESKTOP_MAPS'],
                    'mobile_maps_impressions' => $sums['BUSINESS_IMPRESSIONS_MOBILE_MAPS'],
                    'desktop_search_impressions' => $sums['BUSINESS_IMPRESSIONS_DESKTOP_SEARCH'],
                    'mobile_search_impressions' => $sums['BUSINESS_IMPRESSIONS_MOBILE_SEARCH'],
                    'mobile_search_pct' => $totalImp > 0 ? round(($sums['BUSINESS_IMPRESSIONS_MOBILE_SEARCH'] / $totalImp) * 100) : 0,
                    'mobile_maps_pct' => $totalImp > 0 ? round(($sums['BUSINESS_IMPRESSIONS_MOBILE_MAPS'] / $totalImp) * 100) : 0,
                    'desktop_search_pct' => $totalImp > 0 ? round(($sums['BUSINESS_IMPRESSIONS_DESKTOP_SEARCH'] / $totalImp) * 100) : 0,
                    'desktop_maps_pct' => $totalImp > 0 ? round(($sums['BUSINESS_IMPRESSIONS_DESKTOP_MAPS'] / $totalImp) * 100) : 0,
                    'maps_impressions' => $mapsImp,
                    'search_impressions' => $searchImp,
                    'total_impressions' => $totalImp,
                    'prev_total_impressions' => $prevImpTotal,
                    'yoy_growth_pct' => $yoyGrowthPct,
                    'prev_period_label' => $prevStart->format('M Y').' – '.$prevEnd->format('M Y'),
                    'maps_pct' => $totalImp > 0 ? round(($mapsImp / $totalImp) * 100, 1) : 0,
                    'search_pct' => $totalImp > 0 ? round(($searchImp / $totalImp) * 100, 1) : 0,
                    'desktop_pct' => $totalImp > 0 ? round(($desktopImp / $totalImp) * 100, 1) : 0,
                    'mobile_pct' => $totalImp > 0 ? round(($mobileImp / $totalImp) * 100, 1) : 0,
                    'website_clicks' => $sums['WEBSITE_CLICKS'],
                    'call_clicks' => $sums['CALL_CLICKS'],
                    'direction_requests' => $sums['BUSINESS_DIRECTION_REQUESTS'],
                    'conversations' => $sums['BUSINESS_CONVERSATIONS'],
                    'bookings' => $sums['BUSINESS_BOOKINGS'],
                    'total_actions' => $totalActions,
                    'action_rate_pct' => $totalImp > 0 ? round(($totalActions / $totalImp) * 100, 1) : 0,
                ];
            }
        } catch (\Throwable $e) {
            $result['note'] = 'Unable to reach GBP Performance API right now. Showing Geo-Grid & Competitor audit.';
        }

        return $result;
    }

    /**
     * Build comprehensive Geo-Grid visibility, directional weakness, competitor gap, and improvement plan.
     *
     * @param  Collection<int, MapRankCampaign>  $campaigns
     * @param  array<string, mixed>  $gbpPerformance
     * @return array<string, mixed>
     */
    protected function buildGeoGridProfileAudit($campaigns, string $businessName, ?int $knownReviews, ?float $knownRating, array $gbpPerformance): array
    {
        $keywordRows = [];
        $zoneBuckets = [
            'Center' => [],
            'North' => [],
            'South' => [],
            'East' => [],
            'West' => [],
        ];

        $ownReviews = $knownReviews;
        $ownRating = $knownRating;
        $topCompetitors = [];

        foreach ($campaigns as $campaign) {
            /** @var MapRankScan|null $latestScan */
            $latestScan = $campaign->scans->first();
            $solv = $latestScan?->solv_score !== null ? (float) $latestScan->solv_score : null;
            $avgRank = $latestScan?->avg_rank !== null ? (float) $latestScan->avg_rank : null;
            $top3Pct = $latestScan?->top3_pct !== null ? (float) $latestScan->top3_pct : null;

            $status = 'unscanned';
            if ($solv !== null) {
                if ($solv >= 70) {
                    $status = 'dominant';
                } elseif ($solv >= 35) {
                    $status = 'growth';
                } else {
                    $status = 'critical';
                }
            }

            $keywordRows[] = [
                'uuid' => $campaign->uuid,
                'keyword' => $campaign->keyword,
                'grid_size' => $campaign->grid_size,
                'radius_km' => $campaign->radius_km,
                'avg_rank' => $avgRank,
                'top3_pct' => $top3Pct,
                'solv_score' => $solv,
                'status' => $status,
                'last_scanned_at' => $campaign->last_scanned_at,
            ];

            if (! $latestScan || $latestScan->gridPoints->isEmpty()) {
                continue;
            }

            $mid = (int) floor($latestScan->grid_size / 2);
            foreach ($latestScan->gridPoints as $pt) {
                $effectiveRank = $pt->rank ?? 21;

                if ($pt->row_idx === $mid && $pt->col_idx === $mid) {
                    $zoneBuckets['Center'][] = $effectiveRank;
                }
                if ($pt->row_idx < $mid) {
                    $zoneBuckets['North'][] = $effectiveRank;
                } elseif ($pt->row_idx > $mid) {
                    $zoneBuckets['South'][] = $effectiveRank;
                }
                if ($pt->col_idx > $mid) {
                    $zoneBuckets['East'][] = $effectiveRank;
                } elseif ($pt->col_idx < $mid) {
                    $zoneBuckets['West'][] = $effectiveRank;
                }

                if ($knownReviews === null && $pt->matched_reviews && (! $ownReviews || $pt->matched_reviews > $ownReviews)) {
                    $ownReviews = $pt->matched_reviews;
                }
                if ($knownRating === null && $pt->matched_rating && (! $ownRating || $pt->matched_rating > $ownRating)) {
                    $ownRating = $pt->matched_rating;
                }

                foreach ($pt->competitors ?? [] as $comp) {
                    $title = trim((string) ($comp['title'] ?? ''));
                    if ($title === '') {
                        continue;
                    }
                    $key = mb_strtolower($title);
                    if ($businessName !== '' && str_contains($key, mb_strtolower(explode(' ', $businessName)[0]))) {
                        continue;
                    }
                    if (! isset($topCompetitors[$key])) {
                        $topCompetitors[$key] = [
                            'title' => $title,
                            'top3_hits' => 0,
                            'reviews' => $comp['reviews'] ?? null,
                            'rating' => $comp['rating'] ?? null,
                        ];
                    }
                    if (($comp['rank'] ?? 99) <= 3) {
                        $topCompetitors[$key]['top3_hits']++;
                    }
                    if (! empty($comp['reviews']) && (! $topCompetitors[$key]['reviews'] || $comp['reviews'] > $topCompetitors[$key]['reviews'])) {
                        $topCompetitors[$key]['reviews'] = $comp['reviews'];
                    }
                    if (! empty($comp['rating']) && ! $topCompetitors[$key]['rating']) {
                        $topCompetitors[$key]['rating'] = $comp['rating'];
                    }
                }
            }
        }

        usort($keywordRows, function (array $a, array $b): int {
            return ($b['solv_score'] ?? -1) <=> ($a['solv_score'] ?? -1);
        });

        $scannedRows = array_filter($keywordRows, fn (array $r): bool => $r['avg_rank'] !== null);
        $overallAvgRank = count($scannedRows) > 0
            ? round(array_sum(array_column($scannedRows, 'avg_rank')) / count($scannedRows), 2)
            : null;
        $overallTop3Pct = count($scannedRows) > 0
            ? round(array_sum(array_column($scannedRows, 'top3_pct')) / count($scannedRows), 1)
            : null;
        $overallSolv = count($scannedRows) > 0
            ? round(array_sum(array_column($scannedRows, 'solv_score')) / count($scannedRows), 1)
            : null;

        $zones = [];
        $weakestZone = null;
        $weakestRank = 0.0;
        foreach ($zoneBuckets as $dir => $ranks) {
            $avg = count($ranks) > 0 ? round(array_sum($ranks) / count($ranks), 2) : null;
            $zones[] = [
                'direction' => $dir,
                'avg_rank' => $avg,
                'pins' => count($ranks),
            ];
            if ($avg !== null && $dir !== 'Center' && $avg > $weakestRank) {
                $weakestRank = $avg;
                $weakestZone = $dir;
            }
        }

        uasort($topCompetitors, fn (array $a, array $b): int => $b['top3_hits'] <=> $a['top3_hits']);
        $topLeader = count($topCompetitors) > 0 ? reset($topCompetitors) : null;
        $reviewGap = ($topLeader && ! empty($topLeader['reviews']) && $ownReviews !== null)
            ? max(0, (int) $topLeader['reviews'] - $ownReviews)
            : null;

        // Compute Health Score (0-100)
        $healthScore = 0;
        if ($overallSolv !== null) {
            $healthScore = (int) min(100, round(($overallSolv * 0.6) + (($overallTop3Pct ?? 0) * 0.25) + (($ownRating ?? 4.0) / 5 * 15)));
        } elseif ($ownRating !== null) {
            $healthScore = (int) min(100, round(($ownRating / 5) * 40));
        }

        // Dynamic Prioritized Improvement Plan
        $plan = [];

        $criticalKeywords = array_values(array_filter($keywordRows, fn (array $r): bool => $r['status'] === 'critical' || $r['status'] === 'growth'));
        if (count($criticalKeywords) > 0) {
            $names = implode(', ', array_map(fn (array $r): string => "\"{$r['keyword']}\"", array_slice($criticalKeywords, 0, 3)));
            $plan[] = [
                'priority' => 'P1',
                'title' => 'Boost Low-Visibility Keywords into Local 3-Pack',
                'detail' => "Focus GBP Services, Business Description, and weekly Google Posts on {$names} where Top-3 coverage is below 70%.",
                'impact' => 'High Maps Impressions Lift',
            ];
        }

        if ($reviewGap !== null && $reviewGap > 0 && $topLeader) {
            $plan[] = [
                'priority' => 'P1',
                'title' => "Close {$reviewGap}-Review Authority Gap vs {$topLeader['title']}",
                'detail' => "Top competitor has {$topLeader['reviews']} reviews vs your {$ownReviews}. Target 15-20 new keyword-rich student/patient reviews per week.",
                'impact' => '+15% to +30% SoLV Gain',
            ];
        } elseif ($ownReviews !== null && $ownReviews < 500) {
            $plan[] = [
                'priority' => 'P1',
                'title' => 'Increase Review Velocity & Keyword Mentions',
                'detail' => "Current profile has {$ownReviews} reviews. Encourage customers to mention your target service + city name in their reviews.",
                'impact' => 'Stronger Prominence Signal',
            ];
        }

        if ($weakestZone !== null && $weakestRank > 3.5) {
            $plan[] = [
                'priority' => 'P2',
                'title' => "Strengthen {$weakestZone} Zone Coverage (Avg #{$weakestRank})",
                'detail' => "Your ranking drops in the {$weakestZone} direction of your radius. Publish area-specific GBP updates, geo-tagged campus photos, and local citations.",
                'impact' => 'Wider Geo-Grid Reach',
            ];
        }

        if (! empty($gbpPerformance['keywords'])) {
            $topImpKw = $gbpPerformance['keywords'][0]['keyword'];
            $plan[] = [
                'priority' => 'P2',
                'title' => "Double Down on Top Impression Keyword: \"{$topImpKw}\"",
                'detail' => 'Add this exact high-impression query into GBP Q&A, review replies, and service descriptions to maximize click-throughs.',
                'impact' => 'Higher Calls & Directions',
            ];
        }

        $plan[] = [
            'priority' => 'P3',
            'title' => 'Maintain 100% Review Reply & Weekly GBP Post Cadence',
            'detail' => 'Reply to every new review within 24 hours with natural service keywords and post 2 GBP updates + fresh photos weekly.',
            'impact' => 'Sustained Top-3 Stability',
        ];

        return [
            'summary' => [
                'total_keywords' => $campaigns->count(),
                'scanned_keywords' => count($scannedRows),
                'avg_rank' => $overallAvgRank,
                'top3_pct' => $overallTop3Pct,
                'solv_score' => $overallSolv,
                'health_score' => $healthScore,
                'own_reviews' => $ownReviews,
                'own_rating' => $ownRating,
            ],
            'keyword_performance' => $keywordRows,
            'zone_analysis' => $zones,
            'competitor_benchmark' => [
                'top_leader' => $topLeader,
                'review_gap' => $reviewGap,
            ],
            'improvement_plan' => $plan,
        ];
    }

    /**
     * Build All-Time Star Distribution and Top Mentions (Positive / Neutral / Negative) from cached GBP reviews.
     *
     * @return array<string, mixed>
     */
    protected function buildReviewsInsights(string $locationName, ?int $knownReviews, ?float $knownRating): array
    {
        $reviews = [];
        $cachedTotal = $knownReviews;
        $cachedAvg = $knownRating;

        if ($locationName !== '') {
            try {
                /** @var GoogleBusinessController $gbpController */
                $gbpController = app(GoogleBusinessController::class);
                $cached = $gbpController->getServerData('gbp_reviews_'.md5($locationName));
                if (! is_array($cached) && preg_match('/locations\/(\d+)/', $locationName, $m)) {
                    $cached = $gbpController->getServerData('gbp_reviews_'.md5('locations/'.$m[1]));
                }
                if (is_array($cached)) {
                    $reviews = $cached['reviews'] ?? [];
                    if ($cachedTotal === null && isset($cached['totalReviewCount'])) {
                        $cachedTotal = (int) $cached['totalReviewCount'];
                    }
                    if ($cachedAvg === null && isset($cached['averageRating'])) {
                        $cachedAvg = (float) $cached['averageRating'];
                    }
                }

                // Always fetch at least page 1 (newest 50 reviews) so Today New Reviews is live;
                // fetch up to 60 pages if cache is empty or incomplete.
                $needsFullSync = empty($reviews) || ($cachedTotal !== null && count($reviews) < ($cachedTotal - 5));
                $maxPagesToFetch = $needsFullSync ? 60 : 1;
                if (str_contains($locationName, 'accounts/') && str_contains($locationName, '/locations/')) {
                    $accessToken = $gbpController->resolveAccessToken();
                    if ($accessToken) {
                        if ($needsFullSync) {
                            @set_time_limit(120);
                        }
                        $allRawReviews = [];
                        $pageToken = null;
                        $googleTotal = null;
                        $googleAvg = null;
                        $page = 0;

                        do {
                            $params = ['pageSize' => 50];
                            if ($pageToken) {
                                $params['pageToken'] = $pageToken;
                            }
                            $revRes = Http::timeout(10)
                                ->connectTimeout(5)
                                ->withToken($accessToken)
                                ->get("https://mybusiness.googleapis.com/v4/{$locationName}/reviews", $params);

                            if (! $revRes->successful()) {
                                break;
                            }

                            $pageItems = $revRes->json('reviews', []);
                            if (! empty($pageItems)) {
                                $allRawReviews = array_merge($allRawReviews, $pageItems);
                            }
                            if ($googleTotal === null && $revRes->json('totalReviewCount') !== null) {
                                $googleTotal = (int) $revRes->json('totalReviewCount');
                                if (count($reviews) < ($googleTotal - 5)) {
                                    $maxPagesToFetch = 60;
                                    @set_time_limit(120);
                                }
                            }
                            if ($googleAvg === null && $revRes->json('averageRating') !== null) {
                                $googleAvg = (float) $revRes->json('averageRating');
                            }

                            $pageToken = $revRes->json('nextPageToken');
                            $page++;
                        } while (! empty($pageToken) && $page < $maxPagesToFetch);

                        if (! empty($allRawReviews)) {
                            $formatted = [];
                            foreach ($allRawReviews as $rawRev) {
                                $formatted[] = $gbpController->formatRawGoogleReview($rawRev, $locationName);
                            }
                            $reviews = $gbpController->mergeReviewsWithCache($formatted, $reviews, ! empty($pageToken));
                            $cachedTotal = $googleTotal ?? ($cachedTotal ?? count($reviews));
                            $cachedAvg = $googleAvg ?? $cachedAvg;

                            $gbpController->saveServerData('gbp_reviews_'.md5($locationName), [
                                'reviews' => $reviews,
                                'averageRating' => $cachedAvg,
                                'totalReviewCount' => $cachedTotal,
                                'savedAt' => now()->toIso8601String(),
                            ]);
                        }
                    }
                }
            } catch (\Throwable $e) {
            }
        }

        $starMap = ['FIVE' => 5, 'FOUR' => 4, 'THREE' => 3, 'TWO' => 2, 'ONE' => 1];
        $counts = [5 => 0, 4 => 0, 3 => 0, 2 => 0, 1 => 0];
        $todayNewReviews = 0;
        /** @var GoogleBusinessController $gbpHelper */
        $gbpHelper = app(GoogleBusinessController::class);

        $topicPatterns = [
            'hostel facilities' => '/\bhostel(\s+facilit(y|ies))?\b/i',
            'jee coaching' => '/\bjee(\s+coaching)?\b/i',
            'neet coaching' => '/\bneet(\s+coaching)?\b/i',
            'discipline' => '/\bdisciplin(e|ed)\b/i',
            'supportive teachers' => '/\b(supportive\s+)?(teacher|teachers|faculty|faculties|sir|mam)\b/i',
            'study environment' => '/\b(study\s+)?environment\b/i',
            'management' => '/\bmanagement\b/i',
            'campus & infrastructure' => '/\b(campus|infrastructure|building|classroom|classrooms)\b/i',
            'test series & doubt' => '/\b(test\s+series|doubt|doubts|paper)\b/i',
            'nda & defence' => '/\b(nda|defence|ssb|army|sainik)\b/i',
            'medical & doctors' => '/\b(doctor|doctors|treatment|hospital|nursing|care)\b/i',
            'staff behavior' => '/\b(staff|reception|warden|counsellor)\b/i',
            'fees & scholarship' => '/\b(fee|fees|scholarship)\b/i',
            'results & selection' => '/\b(result|results|selection|selections|rank)\b/i',
            'food & mess' => '/\b(food|mess|canteen)\b/i',
            'library & labs' => '/\b(library|lab|labs|laboratory)\b/i',
            'career & guidance' => '/\b(career|guidance|mentorship|mentor|motivation)\b/i',
            'safety & security' => '/\b(safe|safety|security|cctv)\b/i',
            'cleanliness & hygiene' => '/\b(clean|cleanliness|hygiene|neat)\b/i',
            'transport & bus' => '/\b(bus|transport|conveyance)\b/i',
            'board & school' => '/\b(board|rbse|cbse|school|olympiad)\b/i',
            'principal & director' => '/\b(principal|director|hod)\b/i',
            'study material' => '/\b(material|notes|module|modules|book|books)\b/i',
            'facilities & sports' => '/\b(facility|facilities|sports|ground|playground)\b/i',
            'atmosphere & culture' => '/\b(atmosphere|culture|vibe)\b/i',
        ];

        $topicStats = [];
        foreach ($topicPatterns as $label => $regex) {
            $topicStats[$label] = ['mentions' => 0, 'pos' => 0, 'neg' => 0, 'neu' => 0];
        }

        foreach ($reviews as $rev) {
            $rawStar = strtoupper((string) ($rev['starRating'] ?? 'FIVE'));
            $stars = $starMap[$rawStar] ?? (is_numeric($rawStar) ? (int) $rawStar : 5);
            if ($stars >= 1 && $stars <= 5) {
                $counts[$stars]++;
            }

            $ctime = (string) ($rev['createTime'] ?? '');
            if ($ctime !== '' && $gbpHelper->isCreatedTodayBusinessDay($ctime)) {
                $todayNewReviews++;
            }

            $comment = trim((string) ($rev['comment'] ?? ''));
            if ($comment === '') {
                continue;
            }

            foreach ($topicPatterns as $label => $regex) {
                if (preg_match($regex, $comment)) {
                    $topicStats[$label]['mentions']++;
                    if ($stars >= 4) {
                        $topicStats[$label]['pos']++;
                    } elseif ($stars <= 2) {
                        $topicStats[$label]['neg']++;
                    } else {
                        $topicStats[$label]['neu']++;
                    }
                }
            }
        }

        $countedTotal = array_sum($counts);
        $distribution = [];
        foreach ([5, 4, 3, 2, 1] as $star) {
            $cnt = $counts[$star];
            $distribution[] = [
                'star' => $star,
                'count' => $cnt,
                'pct' => $countedTotal > 0 ? round(($cnt / $countedTotal) * 100) : 0,
            ];
        }

        $topMentions = [];
        foreach ($topicStats as $topic => $st) {
            if ($st['mentions'] < 2) {
                continue;
            }
            $mCount = $st['mentions'];
            $topMentions[] = [
                'topic' => $topic,
                'mentions' => $mCount,
                'positive_pct' => (int) round(($st['pos'] / $mCount) * 100),
                'negative_pct' => (int) round(($st['neg'] / $mCount) * 100),
                'neutral_pct' => (int) round(($st['neu'] / $mCount) * 100),
            ];
        }

        usort($topMentions, fn (array $a, array $b): int => $b['mentions'] <=> $a['mentions']);

        return [
            'total_reviews' => $cachedTotal ?? $countedTotal,
            'analyzed_reviews' => $countedTotal,
            'today_new_reviews' => $todayNewReviews,
            'average_rating' => $cachedAvg,
            'star_distribution' => $distribution,
            'top_mentions' => $topMentions,
        ];
    }

    /**
     * Compare all tracked GBP profiles side-by-side to identify which profiles need SEO work most urgently.
     */
    public function allProfilesSummary(): JsonResponse
    {
        /** @var User|null $user */
        $user = Auth::user();

        $campaigns = MapRankCampaign::query()
            ->with(['scans' => fn ($q) => $q->where('status', 'completed')->latest('id')->limit(1)])
            ->get()
            ->filter(function (MapRankCampaign $campaign) use ($user): bool {
                if (! $user || $user->isAdmin()) {
                    return true;
                }
                if ($campaign->user_id === $user->id) {
                    return true;
                }

                return $user->canAccessLocation($campaign->business_name, (string) ($campaign->location_name ?? ''));
            });

        $grouped = [];
        foreach ($campaigns as $c) {
            $key = $c->location_name ?: ('biz:'.mb_strtolower(trim($c->business_name)));
            if (! isset($grouped[$key])) {
                $grouped[$key] = [
                    'profile_key' => $key,
                    'business_name' => $c->business_name,
                    'location_name' => $c->location_name,
                    'campaigns' => [],
                ];
            }
            $grouped[$key]['campaigns'][] = $c;
        }

        /** @var GoogleBusinessController $gbpController */
        $gbpController = app(GoogleBusinessController::class);

        $rows = [];
        foreach ($grouped as $g) {
            $list = $g['campaigns'];
            $scanned = array_values(array_filter($list, fn (MapRankCampaign $c): bool => $c->last_avg_rank !== null));
            $avgRank = count($scanned) > 0
                ? round(array_sum(array_map(fn (MapRankCampaign $c): float => (float) $c->last_avg_rank, $scanned)) / count($scanned), 2)
                : null;
            $avgTop3 = count($scanned) > 0
                ? round(array_sum(array_map(fn (MapRankCampaign $c): float => (float) ($c->last_top3_pct ?? 0), $scanned)) / count($scanned), 1)
                : null;
            $avgSolv = count($scanned) > 0
                ? round(array_sum(array_map(fn (MapRankCampaign $c): float => (float) ($c->last_solv_score ?? 0), $scanned)) / count($scanned), 1)
                : null;

            $totalReviews = null;
            $avgRating = null;
            if (! empty($g['location_name'])) {
                try {
                    $cached = $gbpController->getServerData('gbp_reviews_'.md5((string) $g['location_name']));
                    if (is_array($cached)) {
                        $totalReviews = isset($cached['totalReviewCount']) ? (int) $cached['totalReviewCount'] : null;
                        $avgRating = isset($cached['averageRating']) ? (float) $cached['averageRating'] : null;
                    }
                } catch (\Throwable $e) {
                }
            }

            $urgency = 0;
            $label = 'Not Scanned';
            $issue = 'Run a Geo-Grid scan to measure local visibility';
            if ($avgSolv !== null) {
                $urgency = (int) max(0, min(100, round(100 - $avgSolv)));
                if ($avgSolv < 35) {
                    $label = 'Needs Urgent Work';
                    $issue = "Low SoLV ({$avgSolv}%) & Avg Rank #{$avgRank} — push into Local 3-Pack";
                } elseif ($avgSolv < 70) {
                    $label = 'Growth Opportunity';
                    $issue = "Moderate SoLV ({$avgSolv}%) — expand 3-Pack coverage beyond center";
                } else {
                    $label = 'Strong / Maintain';
                    $issue = "High visibility ({$avgSolv}% SoLV, Avg #{$avgRank}) — keep review velocity steady";
                }
            } else {
                $urgency = 75;
            }

            $rows[] = [
                'profile_key' => $g['profile_key'],
                'business_name' => $g['business_name'],
                'location_name' => $g['location_name'],
                'tracked_keywords' => count($list),
                'scanned_keywords' => count($scanned),
                'avg_rank' => $avgRank,
                'avg_top3_pct' => $avgTop3,
                'avg_solv' => $avgSolv,
                'total_reviews' => $totalReviews,
                'average_rating' => $avgRating,
                'urgency_score' => $urgency,
                'priority_label' => $label,
                'top_issue' => $issue,
            ];
        }

        usort($rows, fn (array $a, array $b): int => $b['urgency_score'] <=> $a['urgency_score']);

        return response()->json([
            'success' => true,
            'profiles' => $rows,
        ]);
    }

    /**
     * Audit live Google Business Information API fields, unreplied reviews, and performance data
     * to generate Google-style Top Recommendations.
     *
     * @param  array<string, mixed>  $reviewsInsights
     * @param  array<string, mixed>  $gbpPerformance
     * @param  array<string, mixed>  $geoAudit
     * @return array<int, array<string, string>>
     */
    protected function buildTopRecommendations(string $locationName, array $reviewsInsights, array $gbpPerformance, array $geoAudit): array
    {
        $recs = [];

        if ($locationName !== '' && preg_match('/locations\/(\d+)/', $locationName, $m)) {
            $locationId = $m[1];
            try {
                /** @var GoogleBusinessController $gbpController */
                $gbpController = app(GoogleBusinessController::class);
                $accessToken = $gbpController->resolveAccessToken();

                if ($accessToken) {
                    $infoRes = Http::withToken($accessToken)
                        ->timeout(6)
                        ->get("https://mybusinessbusinessinformation.googleapis.com/v1/locations/{$locationId}", [
                            'readMask' => 'title,profile,websiteUri,regularHours,phoneNumbers,categories',
                        ]);

                    if ($infoRes->successful()) {
                        $info = $infoRes->json();
                        $desc = trim((string) ($info['profile']['description'] ?? ''));
                        if ($desc === '' || mb_strlen($desc) < 120) {
                            $recs[] = [
                                'status' => 'action',
                                'title' => 'Add or Expand Business Description',
                                'detail' => $desc === ''
                                    ? 'Your Google Business Profile has no description yet. Add a 500-750 character description with your top services and city.'
                                    : 'Your business description is short ('.mb_strlen($desc).' chars). Expand it up to 750 chars with high-impression keywords.',
                            ];
                        }

                        if (empty($info['websiteUri'])) {
                            $recs[] = [
                                'status' => 'action',
                                'title' => 'Add Your Official Website URL',
                                'detail' => 'Profiles with a verified website link receive higher Website Clicks and stronger Google Search trust.',
                            ];
                        }

                        if (empty($info['regularHours']['periods'])) {
                            $recs[] = [
                                'status' => 'action',
                                'title' => 'Complete Opening & Business Hours',
                                'detail' => 'Customers searching on Google Maps prefer listings with clear daily opening hours.',
                            ];
                        }

                        $extraCats = count($info['categories']['additionalCategories'] ?? []);
                        if ($extraCats === 0) {
                            $recs[] = [
                                'status' => 'tip',
                                'title' => 'Add Secondary Business Categories',
                                'detail' => 'Only 1 primary category is set. Adding relevant secondary categories helps rank for more local search queries.',
                            ];
                        }
                    }
                }

                // Check unreplied reviews from cached reviews
                $cached = $gbpController->getServerData('gbp_reviews_'.md5($locationName));
                if (is_array($cached) && ! empty($cached['reviews'])) {
                    $unreplied = 0;
                    foreach ($cached['reviews'] as $r) {
                        if (empty($r['reviewReply']['comment'])) {
                            $unreplied++;
                        }
                    }
                    if ($unreplied > 0) {
                        $recs[] = [
                            'status' => 'action',
                            'title' => "Reply to {$unreplied} Unreplied Customer Review(s)",
                            'detail' => 'Google recommends replying to every customer review promptly to boost engagement and local trust.',
                        ];
                    }
                }
            } catch (\Throwable $e) {
            }
        }

        if (! empty($gbpPerformance['keywords'])) {
            $topKw = $gbpPerformance['keywords'][0]['keyword'] ?? null;
            if ($topKw) {
                $recs[] = [
                    'status' => 'tip',
                    'title' => "Highlight Top Search Query: \"{$topKw}\"",
                    'detail' => 'Use this high-impression query in your Google Posts, Q&A, and review responses to capture more clicks.',
                ];
            }
        }

        $solv = $geoAudit['summary']['solv_score'] ?? null;
        if ($solv !== null && $solv < 70) {
            $recs[] = [
                'status' => 'tip',
                'title' => 'Post Weekly Updates & Fresh Campus/Business Photos',
                'detail' => 'Regular Google Posts and geo-tagged photos help lift Local 3-Pack visibility (currently '.$solv.'% SoLV).',
            ];
        }

        if (empty($recs)) {
            $recs[] = [
                'status' => 'good',
                'title' => 'Profile Completeness Looks Strong',
                'detail' => 'Keep posting weekly updates, uploading fresh photos, and replying to all new reviews.',
            ];
        }

        return $recs;
    }

    /**
     * Use Gemini AI with a structured prompt built from the full Profile Report
     * to identify exact priority work areas, weak metrics, and 7-day quick wins.
     */
    public function aiProfileRecommendations(Request $request): JsonResponse
    {
        $locationName = trim((string) $request->input('location_name', ''));
        $businessName = trim((string) $request->input('business_name', ''));
        $period = (string) $request->input('period', '6m');
        $language = (string) $request->input('language', 'hinglish');
        $knownReviews = $request->input('total_reviews') !== null ? (int) $request->input('total_reviews') : null;
        $knownRating = $request->input('average_rating') !== null ? (float) $request->input('average_rating') : null;

        if ($locationName === '' && $businessName === '') {
            return response()->json([
                'success' => false,
                'error' => 'Either location_name or business_name is required.',
            ], 422);
        }

        if ($denied = $this->authorizeLocationParams($businessName, $locationName)) {
            return $denied;
        }

        $campaigns = MapRankCampaign::query()
            ->with([
                'scans' => fn ($q) => $q->where('status', 'completed')->latest('id')->limit(1),
                'scans.gridPoints',
            ])
            ->get()
            ->filter(function (MapRankCampaign $c) use ($locationName, $businessName): bool {
                if (! $this->canUserAccessCampaign($c)) {
                    return false;
                }
                if ($locationName !== '' && $c->location_name === $locationName) {
                    return true;
                }

                return $businessName !== '' && mb_strtolower(trim($c->business_name)) === mb_strtolower($businessName);
            })
            ->values();

        $gbpPerformance = $this->fetchGbpPerformanceInsights($locationName, $period);
        $reviewsInsights = $this->buildReviewsInsights($locationName, $knownReviews, $knownRating);
        $geoAudit = $this->buildGeoGridProfileAudit($campaigns, $businessName, $knownReviews, $knownRating, $gbpPerformance);

        $topKeywordsText = collect($gbpPerformance['keywords'] ?? [])
            ->take(12)
            ->map(fn (array $k): string => "{$k['keyword']} ({$k['impressions']} imp)")
            ->implode(', ');

        $mentionsText = collect($reviewsInsights['top_mentions'] ?? [])
            ->take(10)
            ->map(fn (array $m): string => "{$m['topic']}: {$m['mentions']} mentions ({$m['positive_pct']}% pos, {$m['negative_pct']}% neg)")
            ->implode('; ');

        $zonesText = collect($geoAudit['zone_analysis'] ?? [])
            ->map(fn (array $z): string => "{$z['direction']}: ".($z['avg_rank'] !== null ? "#{$z['avg_rank']}" : 'N/A'))
            ->implode(', ');

        $trackedKwText = collect($geoAudit['keyword_performance'] ?? [])
            ->map(fn (array $k): string => "{$k['keyword']} (Avg #".($k['avg_rank'] ?? '—').', SoLV '.($k['solv_score'] ?? '—')."%, {$k['status']})")
            ->implode('; ');

        $m = $gbpPerformance['metrics'] ?? [];
        $summary = $geoAudit['summary'] ?? [];
        $leader = $geoAudit['competitor_benchmark']['top_leader'] ?? null;
        $reviewGap = $geoAudit['competitor_benchmark']['review_gap'] ?? null;

        $langNote = $language === 'english'
            ? 'Write clear, concise, actionable English.'
            : 'Write in clear, natural Hinglish (Hindi + English mix in Roman script) so a local business team can easily understand and act on it.';

        $prompt = "You are a Senior Google Business Profile (GBP) & Local SEO Strategist.\n"
            ."Analyze the following REAL performance, reviews, mentions, and Geo-Grid data for \"{$businessName}\" and tell the owner EXACTLY what they must work on first.\n\n"
            ."=== PROFILE DATA ===\n"
            .'- Total Reviews: '.($reviewsInsights['total_reviews'] ?? $summary['own_reviews'] ?? 'N/A').' | Rating: '.($reviewsInsights['average_rating'] ?? $summary['own_rating'] ?? 'N/A')."\n"
            .'- Performance Views ('.($gbpPerformance['period_label'] ?? $period).'): '.($m['total_impressions'] ?? 0).' (Maps: '.($m['maps_impressions'] ?? 0).', Search: '.($m['search_impressions'] ?? 0).', YoY Growth: '.($m['yoy_growth_pct'] ?? 'N/A')."%)\n"
            .'- Customer Interactions: Total '.($m['total_actions'] ?? 0).' (Calls: '.($m['call_clicks'] ?? 0).', Directions: '.($m['direction_requests'] ?? 0).', Website: '.($m['website_clicks'] ?? 0).', Action Rate: '.($m['action_rate_pct'] ?? 0)."%)\n"
            .'- Top Search Keywords (Impressions): '.($topKeywordsText ?: 'None')."\n"
            .'- Review Top Mentions (Sentiment): '.($mentionsText ?: 'None')."\n"
            .'- Geo-Grid Summary: SEO Health '.($summary['health_score'] ?? 0).'/100, Avg Rank #'.($summary['avg_rank'] ?? 'N/A').', SoLV '.($summary['solv_score'] ?? 'N/A')."%\n"
            .'- Directional Zone Ranks: '.($zonesText ?: 'N/A')."\n"
            .'- Tracked Keywords: '.($trackedKwText ?: 'None')."\n"
            .'- Top Area Competitor: '.($leader ? "{$leader['title']} ({$leader['reviews']} reviews)" : 'N/A').' | Review Gap: '.($reviewGap ?? 'N/A')."\n\n"
            ."{$langNote}\n"
            ."Return STRICT VALID JSON ONLY (no markdown fences) with this exact structure:\n"
            ."{\n"
            ."  \"executive_summary\": \"2-3 sentences summarizing biggest strength and #1 bottleneck\",\n"
            ."  \"focus_areas\": [\n"
            ."    {\n"
            ."      \"priority\": \"P1\",\n"
            ."      \"area\": \"Short title of what to work on\",\n"
            ."      \"current_metric\": \"Exact number from the data above\",\n"
            ."      \"why_it_matters\": \"1 concise sentence\",\n"
            ."      \"action_steps\": [\"Step 1\", \"Step 2\"]\n"
            ."    }\n"
            ."  ],\n"
            ."  \"quick_wins_this_week\": [\"Task 1\", \"Task 2\", \"Task 3\"]\n"
            .'}';

        $apiKey = config('services.gemini.api_key') ?: env('GEMINI_API_KEY');
        $configuredModel = config('services.gemini.model') ?: env('GEMINI_MODEL') ?: 'gemini-2.5-flash';
        $modelsToTry = array_values(array_filter(array_unique([
            $configuredModel,
            'gemini-3.1-flash-lite',
            'gemini-2.5-flash',
            'gemini-3.5-flash-lite',
        ])));

        $aiResult = null;
        $usedModel = null;

        if (! empty($apiKey)) {
            foreach ($modelsToTry as $model) {
                try {
                    $response = Http::timeout(15)->connectTimeout(4)->withHeaders([
                        'x-goog-api-key' => $apiKey,
                    ])->post(
                        "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent",
                        [
                            'contents' => [['parts' => [['text' => $prompt]]]],
                            'generationConfig' => [
                                'temperature' => 0.4,
                                'maxOutputTokens' => 1400,
                                'responseMimeType' => 'application/json',
                            ],
                        ]
                    );

                    if ($response->successful()) {
                        $rawText = (string) ($response->json('candidates.0.content.parts.0.text') ?? '');
                        $cleaned = trim(preg_replace('/^```json\s*|\s*```$/i', '', trim($rawText)));
                        $decoded = json_decode($cleaned, true);
                        if (is_array($decoded) && ! empty($decoded['focus_areas'])) {
                            $aiResult = $decoded;
                            $usedModel = $model;
                            break;
                        }
                    }
                } catch (\Throwable $e) {
                    continue;
                }
            }
        }

        if (! $aiResult) {
            $aiResult = $this->buildFallbackAiPlan($businessName, $gbpPerformance, $reviewsInsights, $geoAudit);
            $usedModel = 'data-engine-fallback';
        }

        return response()->json([
            'success' => true,
            'model' => $usedModel,
            'prompt' => $prompt,
            'ai_plan' => $aiResult,
        ]);
    }

    /**
     * Deterministic fallback plan when Gemini API is unavailable or unconfigured.
     *
     * @param  array<string, mixed>  $gbpPerformance
     * @param  array<string, mixed>  $reviewsInsights
     * @param  array<string, mixed>  $geoAudit
     * @return array<string, mixed>
     */
    protected function buildFallbackAiPlan(string $businessName, array $gbpPerformance, array $reviewsInsights, array $geoAudit): array
    {
        $summary = $geoAudit['summary'] ?? [];
        $m = $gbpPerformance['metrics'] ?? [];
        $focus = [];

        foreach ($reviewsInsights['top_mentions'] ?? [] as $mention) {
            if (($mention['negative_pct'] ?? 0) >= 5) {
                $focus[] = [
                    'priority' => 'P1',
                    'area' => "Improve Customer Experience: {$mention['topic']}",
                    'current_metric' => "{$mention['negative_pct']}% negative ({$mention['mentions']} mentions)",
                    'why_it_matters' => 'Negative review topics directly lower conversion rate and star rating.',
                    'action_steps' => [
                        "Audit recent 1★-3★ reviews mentioning \"{$mention['topic']}\" and resolve root operational issues.",
                        'Reply empathetically to every negative mention and invite them to connect with support.',
                    ],
                ];
                break;
            }
        }

        $solv = $summary['solv_score'] ?? null;
        if ($solv !== null && $solv < 70) {
            $focus[] = [
                'priority' => 'P1',
                'area' => 'Increase Local 3-Pack Visibility (SoLV)',
                'current_metric' => "SoLV {$solv}% · Avg Rank #".($summary['avg_rank'] ?? '—'),
                'why_it_matters' => 'Most Google Maps clicks go to the Top 3 positions.',
                'action_steps' => [
                    'Add your top-impression search keywords naturally into GBP Services and Business Description.',
                    'Publish 2 weekly Google Posts with geo-tagged campus/office photos.',
                ],
            ];
        }

        $actionRate = $m['action_rate_pct'] ?? 0;
        if ($gbpPerformance['connected'] && $actionRate < 5) {
            $focus[] = [
                'priority' => 'P2',
                'area' => 'Boost Profile Views-to-Call/Direction Conversion',
                'current_metric' => "{$actionRate}% Action Rate ({$m['total_actions']} interactions)",
                'why_it_matters' => 'High views with low clicks indicate missing call-to-action or outdated photos/hours.',
                'action_steps' => [
                    'Update cover photo, campus photos, and clear admission/contact CTA in weekly Posts.',
                    'Verify primary phone number, website UTM link, and Q&A section.',
                ],
            ];
        }

        return [
            'executive_summary' => "{$businessName} has strong search visibility, and focusing on low-SoLV keywords, negative review mentions, and conversion CTAs will drive the fastest growth.",
            'focus_areas' => $focus,
            'quick_wins_this_week' => [
                'Reply to all unreplied customer reviews with target service keywords.',
                'Post 2 fresh updates + 5 high-resolution photos on Google Business Profile.',
                'Run a Geo-Grid scan on your top 3 highest-impression Search Keywords.',
            ],
        ];
    }

    /**
     * Generate human-reviewable AI reply drafts for unreplied reviews of a profile,
     * with explicit control over whether to include the target keyword and how many reviews to draft.
     */
    public function keywordReplyDrafts(Request $request): JsonResponse
    {
        $locationName = trim((string) $request->input('location_name', ''));
        $businessName = trim((string) $request->input('business_name', ''));
        $keyword = trim((string) $request->input('keyword', ''));
        $includeKeyword = filter_var($request->input('include_keyword', true), FILTER_VALIDATE_BOOLEAN);
        $limit = max(1, min(20, (int) $request->input('limit', 5)));

        if ($locationName === '') {
            return response()->json(['success' => false, 'error' => 'location_name is required.'], 422);
        }

        if ($denied = $this->authorizeLocationParams($businessName, $locationName)) {
            return $denied;
        }

        /** @var GoogleBusinessController $gbpController */
        $gbpController = app(GoogleBusinessController::class);
        $cached = $gbpController->getServerData('gbp_reviews_'.md5($locationName));
        if (! is_array($cached) && preg_match('/locations\/(\d+)/', $locationName, $m)) {
            $cached = $gbpController->getServerData('gbp_reviews_'.md5('locations/'.$m[1]));
        }

        $reviews = is_array($cached) ? ($cached['reviews'] ?? []) : [];
        $unreplied = [];
        foreach ($reviews as $rev) {
            if (empty($rev['reviewReply']['comment'])) {
                $unreplied[] = $rev;
            }
        }

        // If no unreplied reviews found in cache, fetch live page 1 from Google API
        $v4LocationName = $gbpController->resolveLocationV4Name($locationName);
        if (empty($unreplied) && $v4LocationName) {
            $accessToken = $gbpController->resolveAccessToken();
            if ($accessToken) {
                try {
                    $revRes = Http::timeout(8)
                        ->withToken($accessToken)
                        ->get("https://mybusiness.googleapis.com/v4/{$v4LocationName}/reviews", ['pageSize' => 50]);
                    if ($revRes->successful()) {
                        $fresh = [];
                        foreach ($revRes->json('reviews', []) as $rawRev) {
                            $formatted = $gbpController->formatRawGoogleReview($rawRev, $v4LocationName);
                            $fresh[] = $formatted;
                            if (empty($formatted['reviewReply']['comment'])) {
                                $unreplied[] = $formatted;
                            }
                        }
                        if (! empty($fresh)) {
                            $merged = $gbpController->mergeReviewsWithCache($fresh, $reviews, ! empty($revRes->json('nextPageToken')));
                            $gbpController->saveServerData('gbp_reviews_'.md5($locationName), [
                                'reviews' => $merged,
                                'averageRating' => $revRes->json('averageRating') ?? ($cached['averageRating'] ?? null),
                                'totalReviewCount' => $revRes->json('totalReviewCount') ?? ($cached['totalReviewCount'] ?? count($merged)),
                                'savedAt' => now()->toIso8601String(),
                            ]);
                        }
                    }
                } catch (\Throwable $e) {
                }
            }
        }

        usort($unreplied, fn (array $a, array $b): int => strcmp((string) ($b['createTime'] ?? ''), (string) ($a['createTime'] ?? '')));
        $selected = array_slice($unreplied, 0, $limit);

        if (empty($selected)) {
            return response()->json([
                'success' => true,
                'total_unreplied' => 0,
                'drafts' => [],
            ]);
        }

        $apiKey = config('services.gemini.api_key') ?: env('GEMINI_API_KEY');
        $model = config('services.gemini.model') ?: env('GEMINI_MODEL') ?: 'gemini-2.5-flash';
        $aiBudgetDeadline = microtime(true) + 15.0;

        $drafts = [];
        foreach ($selected as $rev) {
            $reviewer = (string) ($rev['reviewer']['displayName'] ?? 'Customer');
            $starStr = (string) ($rev['starRating'] ?? 'FIVE');
            $comment = trim((string) ($rev['comment'] ?? ''));
            $reviewName = (string) ($rev['name'] ?? '');
            $reviewId = (string) ($rev['reviewId'] ?? basename($reviewName));

            $draftText = '';
            if (! empty($apiKey) && microtime(true) < $aiBudgetDeadline) {
                $kwInstruction = ($includeKeyword && $keyword !== '')
                    ? "Naturally weave the phrase \"{$keyword}\" once into the reply ONLY if it fits the reviewer's context politely and naturally (never force it into a 1-2 star complaint)."
                    : 'Do NOT force any SEO keyword; focus purely on a warm, authentic human response.';

                $prompt = "You are replying on behalf of \"{$businessName}\" on Google Maps.\n"
                    ."Reviewer: {$reviewer} | Rating: {$starStr}\n"
                    .'Review Text: '.($comment !== '' ? "\"{$comment}\"" : '(No written comment, star rating only)')
                    ."\n\nInstructions:\n"
                    ."- Understand what the reviewer specifically wrote and respond directly to their point in 2-3 concise, warm sentences.\n"
                    ."- {$kwInstruction}\n"
                    .'- Return ONLY the final reply text.';

                try {
                    $res = Http::timeout(8)->connectTimeout(3)->withHeaders([
                        'x-goog-api-key' => $apiKey,
                    ])->post(
                        "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent",
                        [
                            'contents' => [['parts' => [['text' => $prompt]]]],
                            'generationConfig' => [
                                'temperature' => 0.65,
                                'maxOutputTokens' => 250,
                            ],
                        ]
                    );
                    if ($res->successful()) {
                        $draftText = trim((string) ($res->json('candidates.0.content.parts.0.text') ?? ''));
                    }
                } catch (\Throwable $e) {
                }
            }

            if ($draftText === '') {
                $isNegative = in_array(strtoupper($starStr), ['ONE', 'TWO'], true);
                if ($isNegative) {
                    $draftText = "Thank you for your feedback, {$reviewer}. We are sorry your experience at {$businessName} did not meet expectations. Please contact our team directly so we can resolve this promptly.";
                } elseif ($includeKeyword && $keyword !== '') {
                    $draftText = "Thank you so much for your wonderful review, {$reviewer}! We are glad you had a great experience at {$businessName} and appreciate your trust in us for {$keyword}.";
                } else {
                    $draftText = "Thank you so much for your kind rating and feedback, {$reviewer}! We truly appreciate your support for {$businessName}.";
                }
            }

            $drafts[] = [
                'reviewName' => $reviewName,
                'reviewId' => $reviewId,
                'reviewer' => $reviewer,
                'starRating' => $starStr,
                'comment' => $comment,
                'createTime' => $rev['createTime'] ?? null,
                'draftReply' => $draftText,
            ];
        }

        return response()->json([
            'success' => true,
            'total_unreplied' => count($unreplied),
            'drafts' => $drafts,
        ]);
    }

    /**
     * Read or update the Google Business Profile description directly via Business Information API.
     */
    public function gbpDescription(Request $request): JsonResponse
    {
        $locationName = trim((string) ($request->input('location_name') ?: $request->query('location_name', '')));
        if ($locationName === '' || ! preg_match('/locations\/(\d+)/', $locationName, $m)) {
            return response()->json(['success' => false, 'error' => 'Valid GBP location_name is required.'], 422);
        }
        if ($denied = $this->authorizeLocationParams('', $locationName)) {
            return $denied;
        }
        $locationId = $m[1];

        /** @var GoogleBusinessController $gbpController */
        $gbpController = app(GoogleBusinessController::class);
        $accessToken = $gbpController->resolveAccessToken();
        if (! $accessToken) {
            return response()->json(['success' => false, 'error' => 'Not authenticated with Google Business Profile.'], 401);
        }

        if ($request->isMethod('get')) {
            $res = Http::withToken($accessToken)
                ->timeout(8)
                ->get("https://mybusinessbusinessinformation.googleapis.com/v1/locations/{$locationId}", [
                    'readMask' => 'profile.description',
                ]);

            if (! $res->successful()) {
                return response()->json([
                    'success' => false,
                    'error' => $res->json('error.message') ?? 'Could not fetch GBP description.',
                ], 400);
            }

            return response()->json([
                'success' => true,
                'description' => (string) ($res->json('profile.description') ?? ''),
            ]);
        }

        $description = mb_substr(trim((string) $request->input('description', '')), 0, 750);
        if ($description === '') {
            return response()->json(['success' => false, 'error' => 'Description cannot be empty.'], 422);
        }

        $patchRes = Http::withToken($accessToken)
            ->timeout(10)
            ->patch("https://mybusinessbusinessinformation.googleapis.com/v1/locations/{$locationId}?updateMask=profile.description", [
                'profile' => [
                    'description' => $description,
                ],
            ]);

        if (! $patchRes->successful()) {
            return response()->json([
                'success' => false,
                'error' => $patchRes->json('error.message') ?? 'Failed to update GBP description.',
            ], 400);
        }

        return response()->json([
            'success' => true,
            'description' => $description,
        ]);
    }
}
