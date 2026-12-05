<?php

namespace App\Console\Commands;

use App\Models\MapRankScan;
use App\Services\MapRankScannerService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class MapRankWorkerCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'maprank:worker {--once : Process one pending scan and exit} {--sleep=3 : Seconds to wait between polls}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Poll live MySQL for pending MapRank Pro scans and execute them using local Python Playwright';

    /**
     * Execute the console command.
     */
    public function handle(MapRankScannerService $scannerService): int
    {
        $this->info('MapRank Pro Local Playwright Worker started. Listening for pending scans...');
        $sleepSeconds = max(1, (int) $this->option('sleep'));

        do {
            try {
                $scan = MapRankScan::query()
                    ->where('status', 'pending')
                    ->oldest('id')
                    ->first();

                if ($scan) {
                    $this->info("Processing scan {$scan->uuid} (Campaign #{$scan->campaign_id}, {$scan->grid_size}x{$scan->grid_size})...");
                    $result = $scannerService->runScan($scan);
                    if ($result->status === 'completed') {
                        $this->info("Completed {$scan->uuid}: Avg #{$result->avg_rank}, Top3 {$result->top3_pct}%, SoLV {$result->solv_score}%");
                    } else {
                        $this->error("Failed {$scan->uuid}: {$result->error_message}");
                    }
                }
            } catch (\Throwable $e) {
                $this->warn('Worker transient error (retrying): '.$e->getMessage());
                try {
                    DB::purge();
                    DB::reconnect();
                } catch (\Throwable) {
                }
            }

            if ($this->option('once')) {
                break;
            }

            sleep($sleepSeconds);
        } while (true);

        return self::SUCCESS;
    }
}
