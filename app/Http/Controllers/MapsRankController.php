<?php

namespace App\Http\Controllers;

use App\Jobs\RunMapsRankScan;
use App\Models\RankBusiness;
use App\Models\RankClient;
use App\Models\RankKeyword;
use App\Models\RankScan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MapsRankController extends Controller
{
    public function clients(Request $request): JsonResponse
    {
        return response()->json([
            'data' => RankClient::query()
                ->where('owner_user_id', $request->user()->id)
                ->withCount('businesses')
                ->latest()
                ->paginate(25),
        ]);
    }

    public function storeClient(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'contact_name' => ['nullable', 'string', 'max:160'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
        ]);

        $client = RankClient::create([...$data, 'owner_user_id' => $request->user()->id]);

        return response()->json(['data' => $client], 201);
    }

    public function businesses(Request $request): JsonResponse
    {
        $businesses = RankBusiness::query()
            ->whereHas('client', fn ($query) => $query->where('owner_user_id', $request->user()->id))
            ->with(['client:id,name', 'keywords'])
            ->latest()
            ->paginate(25);

        return response()->json(['data' => $businesses]);
    }

    public function storeBusiness(Request $request): JsonResponse
    {
        $data = $request->validate([
            'client_id' => [
                'required', 'integer',
                Rule::exists('rank_clients', 'id')->where('owner_user_id', $request->user()->id),
            ],
            'business_name' => ['required', 'string', 'max:180'],
            'gbp_location_name' => ['nullable', 'string', 'max:255'],
            'google_place_id' => ['nullable', 'string', 'max:255'],
            'google_cid' => ['nullable', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'language_code' => ['nullable', 'string', 'max:10'],
            'country_code' => ['nullable', 'string', 'size:2'],
        ]);

        $business = RankBusiness::create($data);

        return response()->json(['data' => $business], 201);
    }

    public function storeKeyword(Request $request, RankBusiness $business): JsonResponse
    {
        $this->authorizeBusiness($request, $business);

        $data = $request->validate([
            'keyword' => ['required', 'string', 'max:255'],
        ]);

        $keyword = RankKeyword::firstOrCreate([
            'business_id' => $business->id,
            'keyword' => trim($data['keyword']),
        ]);

        return response()->json(['data' => $keyword], $keyword->wasRecentlyCreated ? 201 : 200);
    }

    public function storeScan(Request $request, RankBusiness $business): JsonResponse
    {
        $this->authorizeBusiness($request, $business);

        $data = $request->validate([
            'grid_size' => ['required', 'integer', Rule::in([3, 5])],
            'grid_spacing_meters' => ['required', 'integer', 'between:100,10000'],
        ]);

        if (! $business->keywords()->where('is_active', true)->exists()) {
            return response()->json(['message' => 'Add at least one active keyword before starting a scan.'], 422);
        }

        if (blank($business->google_place_id) && blank($business->google_cid)) {
            return response()->json(['message' => 'Add the Google Place ID or CID so the tracker can identify the correct business in Maps results.'], 422);
        }

        $scan = RankScan::create([
            'business_id' => $business->id,
            'grid_size' => $data['grid_size'],
            'grid_spacing_meters' => $data['grid_spacing_meters'],
            'status' => 'queued',
        ]);

        RunMapsRankScan::dispatch($scan);

        return response()->json(['data' => $scan], 202);
    }

    public function scans(Request $request, RankBusiness $business): JsonResponse
    {
        $this->authorizeBusiness($request, $business);

        return response()->json([
            'data' => $business->scans()->withCount('results')->latest()->paginate(20),
        ]);
    }

    public function showScan(Request $request, RankScan $scan): JsonResponse
    {
        $business = $scan->business()->firstOrFail();
        $this->authorizeBusiness($request, $business);

        return response()->json([
            'data' => $scan->load(['business:id,business_name', 'results.keyword:id,keyword']),
        ]);
    }

    private function authorizeBusiness(Request $request, RankBusiness $business): void
    {
        abort_unless(
            $business->client()->where('owner_user_id', $request->user()->id)->exists(),
            404,
        );
    }
}
