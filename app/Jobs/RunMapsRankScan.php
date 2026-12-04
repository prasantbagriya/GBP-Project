<?php

namespace App\Jobs;

use App\Models\RankResult;
use App\Models\RankScan;
use App\Services\DataForSeoMapsService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Throwable;

class RunMapsRankScan implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $timeout = 3600;

    public function __construct(public RankScan $scan)
    {
    }

    public function handle(DataForSeoMapsService $maps): void
    {
        $scan = $this->scan->fresh(['business.keywords']);

        if (! $scan) {
            return;
        }

        $business = $scan->business;
        $keywords = $business->keywords->where('is_active', true);
        $points = $maps->buildGrid($business, $scan->grid_size, $scan->grid_spacing_meters);
        $scan->forceFill([
            'status' => 'running',
            'total_points' => count($points) * $keywords->count(),
            'completed_points' => 0,
            'started_at' => now(),
            'error_message' => null,
        ])->save();

        try {
            foreach ($keywords as $keyword) {
                foreach ($points as $point) {
                    $result = $maps->fetchPosition(
                        $business,
                        $keyword->keyword,
                        $point['latitude'],
                        $point['longitude'],
                    );

                    RankResult::updateOrCreate(
                        [
                            'scan_id' => $scan->id,
                            'keyword_id' => $keyword->id,
                            'grid_index' => $point['index'],
                        ],
                        [
                            'latitude' => $point['latitude'],
                            'longitude' => $point['longitude'],
                            'rank_position' => $result['rank'],
                            'is_found' => $result['rank'] !== null,
                            'matched_place_id' => $result['place_id'],
                            'matched_cid' => $result['cid'],
                            'top_results' => $result['top_results'],
                        ],
                    );

                    $scan->increment('completed_points');
                }
            }

            $scan->update(['status' => 'completed', 'completed_at' => now()]);
        } catch (Throwable $exception) {
            $scan->update([
                'status' => 'failed',
                'error_message' => mb_substr($exception->getMessage(), 0, 2000),
                'completed_at' => now(),
            ]);

            throw $exception;
        }
    }
}
