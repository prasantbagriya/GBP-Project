<?php

namespace App\Services;

use App\Models\RankBusiness;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class DataForSeoMapsService
{
    /**
     * Build a square grid around a business using a local east/north approximation.
     *
     * @return array<int, array{index:int, latitude:float, longitude:float}>
     */
    public function buildGrid(RankBusiness $business, int $size, int $spacingMeters): array
    {
        $points = [];
        $half = intdiv($size, 2);
        $latitude = (float) $business->latitude;
        $longitude = (float) $business->longitude;
        $latMeters = 111_320;
        $lonMeters = max(1, 111_320 * cos(deg2rad($latitude)));
        $index = 0;

        for ($row = -$half; $row <= $half; $row++) {
            for ($column = -$half; $column <= $half; $column++) {
                $points[] = [
                    'index' => $index++,
                    'latitude' => round($latitude + ($row * $spacingMeters / $latMeters), 7),
                    'longitude' => round($longitude + ($column * $spacingMeters / $lonMeters), 7),
                ];
            }
        }

        return $points;
    }

    /**
     * Fetch one Maps SERP result set for a keyword and grid coordinate.
     *
     * @return array{rank:?int, place_id:?string, cid:?string, top_results:array<int, array<string, mixed>>}
     */
    public function fetchPosition(RankBusiness $business, string $keyword, float $latitude, float $longitude): array
    {
        $login = (string) config('services.dataforseo.login');
        $password = (string) config('services.dataforseo.password');

        if ($login === '' || $password === '') {
            throw new RuntimeException('DataForSEO credentials are not configured.');
        }

        $response = Http::withBasicAuth($login, $password)
            ->acceptJson()
            ->timeout(60)
            ->post('https://api.dataforseo.com/v3/serp/google/maps/live/advanced', [[
                'keyword' => $keyword,
                'location_coordinate' => sprintf('%.7f,%.7f,14', $latitude, $longitude),
                'language_code' => $business->language_code ?: 'en',
                'depth' => 20,
            ]]);

        if (! $response->successful()) {
            throw new RuntimeException('DataForSEO request failed with HTTP '.$response->status().'.');
        }

        $payload = $response->json();
        $task = data_get($payload, 'tasks.0');

        if (! is_array($task) || (int) data_get($task, 'status_code', 0) >= 40000) {
            throw new RuntimeException((string) data_get($task, 'status_message', 'DataForSEO returned an invalid task response.'));
        }

        $items = data_get($task, 'result.0.items', []);
        $rank = null;
        $matchedPlaceId = null;
        $matchedCid = null;
        $topResults = [];

        foreach (array_slice(is_array($items) ? $items : [], 0, 20) as $index => $item) {
            if (! is_array($item)) {
                continue;
            }

            $placeId = isset($item['place_id']) ? (string) $item['place_id'] : null;
            $cid = isset($item['cid']) ? (string) $item['cid'] : null;
            $position = (int) ($item['rank_group'] ?? ($index + 1));

            $topResults[] = [
                'position' => $position,
                'title' => $item['title'] ?? null,
                'place_id' => $placeId,
                'cid' => $cid,
                'address' => $item['address'] ?? null,
            ];

            $placeMatches = $business->google_place_id && $placeId && hash_equals($business->google_place_id, $placeId);
            $cidMatches = $business->google_cid && $cid && hash_equals($business->google_cid, $cid);

            if (($placeMatches || $cidMatches) && ($rank === null || $position < $rank)) {
                $rank = $position;
                $matchedPlaceId = $placeId;
                $matchedCid = $cid;
            }
        }

        return [
            'rank' => $rank,
            'place_id' => $matchedPlaceId,
            'cid' => $matchedCid,
            'top_results' => $topResults,
        ];
    }
}
