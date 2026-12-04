<?php

namespace App\Services;

use App\Models\MapRankGridPoint;
use App\Models\MapRankScan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;

class MapRankScannerService
{
    /**
     * Generate N x N geo-grid coordinates centered on (centerLat, centerLng)
     * spanning [-radiusKm, +radiusKm] along both latitude and longitude axes.
     *
     * @return array<int, array{row_idx: int, col_idx: int, lat: float, lng: float}>
     */
    public function generateGridCoordinates(float $centerLat, float $centerLng, int $gridSize, float $radiusKm): array
    {
        $gridSize = max(3, min(9, $gridSize));
        if ($gridSize % 2 === 0) {
            $gridSize++;
        }

        $half = intdiv($gridSize, 2);
        $latDegPerKm = 1.0 / 111.32;
        $cosLat = max(0.1, cos(deg2rad($centerLat)));
        $lngDegPerKm = 1.0 / (111.32 * $cosLat);

        $points = [];
        for ($row = 0; $row < $gridSize; $row++) {
            // Top row (+radiusKm north) down to bottom row (-radiusKm south)
            $normY = $half > 0 ? (($half - $row) / $half) : 0.0;
            $lat = round($centerLat + ($normY * $radiusKm * $latDegPerKm), 7);

            for ($col = 0; $col < $gridSize; $col++) {
                // Left col (-radiusKm west) to right col (+radiusKm east)
                $normX = $half > 0 ? (($col - $half) / $half) : 0.0;
                $lng = round($centerLng + ($normX * $radiusKm * $lngDegPerKm), 7);

                $points[] = [
                    'row_idx' => $row,
                    'col_idx' => $col,
                    'lat' => $lat,
                    'lng' => $lng,
                ];
            }
        }

        return $points;
    }

    /**
     * Check whether Python Playwright + Chromium can run directly on this host.
     */
    public function canRunLocally(): bool
    {
        if (app()->environment('testing') || PHP_OS_FAMILY === 'Windows') {
            return true;
        }

        $pythonBin = config('services.map_rank.python_bin') ?: env('MAP_RANK_PYTHON_BIN', 'python3');
        $check = Process::timeout(8)->run([
            $pythonBin,
            '-c',
            'import os, glob; from playwright.sync_api import sync_playwright; paths = glob.glob(os.path.expanduser("~/.cache/ms-playwright/chromium*/chrome*/chrome*")); print("OK" if paths else "MISSING")',
        ]);

        return $check->successful() && str_contains($check->output(), 'OK');
    }

    /**
     * Execute a MapRankScan via the Python Playwright scanner and persist all grid points.
     */
    public function runScan(MapRankScan $scan): MapRankScan
    {
        $campaign = $scan->campaign;
        $points = $this->generateGridCoordinates(
            (float) $campaign->center_lat,
            (float) $campaign->center_lng,
            (int) $scan->grid_size,
            (float) $scan->radius_km
        );

        $scan->update([
            'status' => 'running',
            'total_points' => count($points),
            'completed_points' => 0,
            'started_at' => now(),
            'error_message' => null,
        ]);

        $tmpDir = storage_path('app/map_rank_tmp');
        if (! File::isDirectory($tmpDir)) {
            File::makeDirectory($tmpDir, 0755, true);
        }

        $inputFile = $tmpDir.'/scan_'.$scan->id.'_'.Str::random(6).'.json';
        $payload = [
            'keyword' => $campaign->keyword,
            'business_name' => $campaign->business_name,
            'place_id' => $campaign->place_id,
            'points' => $points,
        ];

        File::put($inputFile, json_encode($payload, JSON_UNESCAPED_UNICODE));

        try {
            $pythonBin = config('services.map_rank.python_bin') ?: env('MAP_RANK_PYTHON_BIN', 'python');
            $scriptPath = base_path('scripts/map_rank_scanner.py');

            $result = Process::timeout(300)->run([
                $pythonBin,
                $scriptPath,
                '--input',
                $inputFile,
            ]);

            if (! $result->successful()) {
                $errOutput = trim($result->errorOutput() ?: $result->output());
                throw new \RuntimeException('Scanner process failed: '.($errOutput ?: 'Unknown error'));
            }

            $decoded = json_decode(trim($result->output()), true);
            if (! is_array($decoded) || empty($decoded['success'])) {
                $errMsg = is_array($decoded) ? ($decoded['error'] ?? 'Invalid scanner response') : 'Unable to parse scanner output';
                throw new \RuntimeException($errMsg);
            }

            $scannedPoints = $decoded['results'] ?? [];
            $now = now();
            $rankSum = 0;
            $top3Count = 0;
            $solvSum = 0.0;

            $scan->gridPoints()->delete();

            foreach ($scannedPoints as $pt) {
                $rank = isset($pt['rank']) && $pt['rank'] !== null ? (int) $pt['rank'] : null;
                $effectiveRank = $rank !== null ? min(21, max(1, $rank)) : 21;
                $rankSum += $effectiveRank;

                if ($rank !== null && $rank <= 3) {
                    $top3Count++;
                }

                // Share of Local Voice (SoLV): #1 = 100%, #20 = 5%, 21+ = 0%
                $solvSum += max(0.0, (21 - $effectiveRank) / 20.0 * 100.0);

                MapRankGridPoint::create([
                    'scan_id' => $scan->id,
                    'row_idx' => (int) ($pt['row_idx'] ?? 0),
                    'col_idx' => (int) ($pt['col_idx'] ?? 0),
                    'lat' => (float) ($pt['lat'] ?? 0),
                    'lng' => (float) ($pt['lng'] ?? 0),
                    'rank' => $rank,
                    'matched_title' => $pt['matched_title'] ?? null,
                    'matched_rating' => isset($pt['matched_rating']) ? (float) $pt['matched_rating'] : null,
                    'matched_reviews' => isset($pt['matched_reviews']) ? (int) $pt['matched_reviews'] : null,
                    'competitors' => $pt['competitors'] ?? [],
                    'scanned_at' => $now,
                ]);
            }

            $totalCount = max(1, count($scannedPoints));
            $avgRank = round($rankSum / $totalCount, 2);
            $top3Pct = round(($top3Count / $totalCount) * 100, 2);
            $solvScore = round($solvSum / $totalCount, 2);

            $scan->update([
                'status' => 'completed',
                'completed_points' => count($scannedPoints),
                'avg_rank' => $avgRank,
                'top3_count' => $top3Count,
                'top3_pct' => $top3Pct,
                'solv_score' => $solvScore,
                'completed_at' => $now,
            ]);

            $campaign->update([
                'last_scanned_at' => $now,
                'last_avg_rank' => $avgRank,
                'last_top3_pct' => $top3Pct,
                'last_solv_score' => $solvScore,
            ]);
        } catch (\Throwable $e) {
            $cleanError = $e->getMessage();
            if (
                str_contains($cleanError, "Executable doesn't exist")
                || str_contains($cleanError, 'Unable to launch Chromium')
                || str_contains($cleanError, "No module named 'playwright'")
            ) {
                $cleanError = 'Playwright Chromium browser is not available on this shared hosting server. Please run scans from your local dashboard (http://127.0.0.1:3000) — results sync automatically to this live database.';
            }

            $scan->update([
                'status' => 'failed',
                'error_message' => $cleanError,
                'completed_at' => now(),
            ]);
        } finally {
            if (File::exists($inputFile)) {
                @File::delete($inputFile);
            }
        }

        return $scan->fresh(['gridPoints']);
    }
}
