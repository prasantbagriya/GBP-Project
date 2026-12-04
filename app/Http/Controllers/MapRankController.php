<?php

namespace App\Http\Controllers;

use App\Jobs\RunMapRankScanJob;
use App\Models\MapRankCampaign;
use App\Models\MapRankScan;
use App\Models\User;
use App\Services\MapRankScannerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class MapRankController extends Controller
{
    public function __construct(
        protected MapRankScannerService $scannerService
    ) {}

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
        if ($user && ! $user->isAdmin() && ! empty($validated['location_name'])) {
            if (! $user->canAccessLocation($validated['business_name'], $validated['location_name'])) {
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
     * Delete a rank tracking campaign.
     */
    public function destroy(string $uuid): JsonResponse
    {
        $campaign = MapRankCampaign::where('uuid', $uuid)->firstOrFail();

        /** @var User|null $user */
        $user = Auth::user();
        if ($user && ! $user->isAdmin() && $campaign->user_id !== $user->id) {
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

        return response()->json([
            'success' => true,
            'scan' => $scan,
        ]);
    }
}
