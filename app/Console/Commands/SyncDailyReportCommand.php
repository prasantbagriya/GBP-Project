<?php

namespace App\Console\Commands;

use App\Http\Controllers\GoogleBusinessController;
use Illuminate\Console\Command;

class SyncDailyReportCommand extends Command
{
    protected $signature = 'gbp:sync-daily-report';

    protected $description = 'Refresh live multi-profile GBP counts and record rating or review change events.';

    public function handle(GoogleBusinessController $controller): int
    {
        $report = $controller->refreshMultiProfileReportForSystem();
        if (! $report) {
            $this->warn('Google OAuth token not connected; skipped live sync.');

            return self::SUCCESS;
        }

        $count = count($report['locations'] ?? []);
        $changes = count($report['recentChanges'] ?? []);
        $this->info("Synced {$count} GBP profiles ({$changes} recent change events logged).");

        return self::SUCCESS;
    }
}
