<?php

namespace App\Jobs;

use App\Models\MapRankScan;
use App\Services\MapRankScannerService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class RunMapRankScanJob implements ShouldQueue
{
    use Queueable;

    public int $timeout = 300;

    public function __construct(
        public MapRankScan $scan
    ) {}

    public function handle(MapRankScannerService $scannerService): void
    {
        $scannerService->runScan($this->scan);
    }
}
