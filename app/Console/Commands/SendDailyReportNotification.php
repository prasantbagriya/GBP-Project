<?php

namespace App\Console\Commands;

use App\Http\Controllers\GoogleBusinessController;
use App\Models\GbpSystemData;
use App\Models\ReviewReport;
use App\Services\FirebaseNotificationService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;

class SendDailyReportNotification extends Command
{
    protected $signature = 'gbp:send-daily-report-notification
                            {--slot=auto : Time slot (midday for 12:00 PM, evening for 5:00 PM, or auto)}
                            {--scheduled : Enforce once-per-day idempotency guard for cron window dispatches}
                            {--dry-run : Build the English daily report notification without sending via FCM}';

    protected $description = 'Build the daily GBP review report in English and send Firebase push notifications at 12:00 PM and 5:00 PM IST reminding mobile app users to share the report in the group.';

    public function handle(FirebaseNotificationService $fcm, GoogleBusinessController $controller): int
    {
        $tz = 'Asia/Kolkata';
        $nowIst = Carbon::now($tz);
        $slot = strtolower((string) $this->option('slot'));
        if (! in_array($slot, ['midday', 'evening'], true)) {
            $slot = $nowIst->hour < 15 ? 'midday' : 'evening';
        }

        $todayDate = $this->resolveBusinessDate($nowIst);
        $isScheduled = (bool) $this->option('scheduled');
        $isDryRun = (bool) $this->option('dry-run');
        $sentStateKey = "gbp_fcm_daily_sent_{$todayDate}_{$slot}";

        if ($isScheduled && ! $isDryRun) {
            $alreadySent = (bool) (Cache::get($sentStateKey) ?: GbpSystemData::where('key', $sentStateKey)->exists());
            if ($alreadySent) {
                $this->info("Daily report notification already dispatched for {$todayDate} ({$slot}).");

                return self::SUCCESS;
            }
            if (! Cache::add("gbp_fcm_daily_lock_{$todayDate}_{$slot}", true, now()->addMinutes(45))) {
                $this->info("Another worker is already sending {$todayDate} ({$slot}).");

                return self::SUCCESS;
            }
        }

        // Refresh live Google counts & record rating/review change logs before generating the daily report
        if (! $isDryRun) {
            try {
                $controller->refreshMultiProfileReportForSystem();
            } catch (\Throwable $e) {
                Log::warning('Pre-notification multi-profile live sync failed: '.$e->getMessage());
            }
        }

        $reportSummary = $this->buildEnglishReportPayload($todayDate, $nowIst, $slot);

        $timeLabel = $slot === 'midday' ? '12:00 PM' : '5:00 PM';
        $title = "{$timeLabel} Daily GBP Report — Share in Group";

        if ($reportSummary['total_profiles'] > 0) {
            $body = "Today's {$timeLabel} GBP Review Report is ready: +{$reportSummary['today_new']} new reviews across {$reportSummary['total_profiles']} profiles (Avg {$reportSummary['avg_rating']}★). Reminder: Please share the report in the WhatsApp group.";
        } else {
            $body = "Reminder ({$timeLabel}): Please open the GBP Panel, review today's Daily Growth Report, and share it in the WhatsApp group.";
        }

        $data = [
            'action' => 'share_daily_report',
            'slot' => $slot,
            'time_label' => $timeLabel,
            'report_date' => $todayDate,
            'total_profiles' => (string) $reportSummary['total_profiles'],
            'today_new_reviews' => (string) $reportSummary['today_new'],
            'combined_total_reviews' => (string) $reportSummary['total_reviews'],
            'average_rating' => (string) $reportSummary['avg_rating'],
            'report_text' => $reportSummary['report_text'],
        ];

        if ($this->option('dry-run')) {
            $this->info("[DRY-RUN] {$title}");
            $this->line($body);
            $this->line("--- Report Preview ---\n".$reportSummary['report_text']);

            return self::SUCCESS;
        }

        $result = $fcm->sendToAllActiveDevices($title, $body, $data);

        Log::info('Daily GBP report FCM notification processed', [
            'slot' => $slot,
            'date' => $todayDate,
            'result' => $result,
        ]);

        if (! $result['configured']) {
            $this->warn('Firebase is not configured yet (set FIREBASE_PROJECT_ID and FIREBASE_CREDENTIALS).');
            $this->line("Prepared notification: {$title} | {$body}");

            return self::SUCCESS;
        }

        if ($isScheduled && $result['configured'] && (($result['sent'] ?? 0) > 0 || ! empty($result['topic_sent']))) {
            try {
                Cache::forever($sentStateKey, $nowIst->toIso8601String());
                GbpSystemData::updateOrCreate(
                    ['key' => $sentStateKey],
                    ['value' => json_encode(['sent_at' => $nowIst->toIso8601String(), 'slot' => $slot])]
                );
            } catch (\Throwable $e) {
                Log::warning('Failed to persist FCM sent marker: '.$e->getMessage());
            }
        }

        $this->info("Sent: {$result['sent']}, Failed: {$result['failed']}, Deactivated: {$result['deactivated']}, Topic sent: ".($result['topic_sent'] ? 'yes' : 'no'));

        return self::SUCCESS;
    }

    /**
     * Resolve the business date using the 5:00 AM IST daily cutoff.
     */
    protected function resolveBusinessDate(Carbon $nowIst): string
    {
        return $nowIst->hour < 5
            ? $nowIst->copy()->subDay()->toDateString()
            : $nowIst->toDateString();
    }

    /**
     * Build the English daily GBP report summary and WhatsApp-ready text.
     *
     * @return array{total_profiles: int, today_new: int, total_reviews: int, avg_rating: string, report_text: string}
     */
    protected function buildEnglishReportPayload(string $todayDate, Carbon $nowIst, string $slot): array
    {
        $locations = [];
        $businessCarbon = Carbon::createFromFormat('Y-m-d', $todayDate, 'Asia/Kolkata');
        $weekStartStr = $businessCarbon->copy()->startOfWeek(Carbon::MONDAY)->toDateString();
        $todayDayIdx = ((int) $businessCarbon->dayOfWeekIso) - 1;
        $targetsKey = 'gbp_review_targets_'.$weekStartStr;

        $savedTargets = Cache::get($targetsKey);
        if (! is_array($savedTargets)) {
            $sqlTargets = GbpSystemData::where('key', $targetsKey)->first();
            $decodedTargets = $sqlTargets && is_string($sqlTargets->value)
                ? json_decode($sqlTargets->value, true)
                : null;
            $savedTargets = is_array($decodedTargets) ? $decodedTargets : [];
        }
        $savedTargets = GoogleBusinessController::getTargetsWithCarryForward($weekStartStr, $savedTargets);

        // 1. Prefer today's SQL ReviewReport items
        $sqlReport = ReviewReport::with('items')->whereDate('report_date', $todayDate)->first();
        if ($sqlReport && $sqlReport->items->isNotEmpty()) {
            foreach ($sqlReport->items as $row) {
                $locations[] = [
                    'id' => (string) $row->location_name,
                    'v4Name' => null,
                    'title' => $row->title,
                    'totalReviews' => (int) $row->total_reviews,
                    'beforeTodayReviews' => (int) $row->before_today_reviews,
                    'todayNewReviews' => max((int) $row->today_new_reviews, max(0, (int) $row->difference)),
                    'averageRating' => round((float) $row->average_rating, 1),
                    'assignedStaffBracket' => GoogleBusinessController::getPermanentStaffBracket((string) $row->title),
                    'assignedStaffPhone' => GoogleBusinessController::getPermanentStaffPhone((string) $row->title),
                ];
            }
        }

        // 2. Fallback to today's disk report cache if SQL table has no rows yet
        if (empty($locations)) {
            $storageDir = storage_path('app/gbp_data');
            if (File::isDirectory($storageDir)) {
                foreach (File::files($storageDir) as $file) {
                    $name = $file->getFilename();
                    if (! str_starts_with($name, 'gbp_multi_report_') || str_contains($name, '_202')) {
                        continue;
                    }
                    $decoded = json_decode((string) File::get($file->getRealPath()), true);
                    if (! is_array($decoded) || empty($decoded['locations'])) {
                        continue;
                    }
                    foreach ($decoded['locations'] as $loc) {
                        $title = (string) ($loc['title'] ?? 'Google Profile');
                        $locations[] = [
                            'id' => (string) ($loc['id'] ?? $loc['name'] ?? ''),
                            'v4Name' => isset($loc['v4Name']) ? (string) $loc['v4Name'] : null,
                            'title' => $title,
                            'totalReviews' => (int) ($loc['totalReviews'] ?? 0),
                            'beforeTodayReviews' => (int) ($loc['beforeTodayReviews'] ?? 0),
                            'todayNewReviews' => max((int) ($loc['todayNewReviews'] ?? 0), max(0, (int) ($loc['difference'] ?? 0))),
                            'averageRating' => round((float) ($loc['averageRating'] ?? 0), 1),
                            'assignedStaffBracket' => GoogleBusinessController::getPermanentStaffBracket($title),
                            'assignedStaffPhone' => GoogleBusinessController::getPermanentStaffPhone($title),
                        ];
                    }
                    break;
                }
            }
        }

        usort($locations, function (array $a, array $b): int {
            if ($a['averageRating'] == $b['averageRating']) {
                return $a['totalReviews'] <=> $b['totalReviews'];
            }

            return $a['averageRating'] <=> $b['averageRating'];
        });

        $totalProfiles = count($locations);
        $todayNew = 0;
        $totalReviews = 0;
        $ratingSum = 0.0;
        $ratedCount = 0;
        $combinedTarget = 0;
        $combinedDelivered = 0;
        $hasTargetsConfigured = ! empty($savedTargets);

        $dateFormatted = $nowIst->format('j F Y');
        $timeFormatted = $slot === 'midday' ? '12:00 PM' : '5:00 PM';

        $lines = [
            '*Daily Google Business Profile Report*',
            "Date: {$dateFormatted} | Time: {$timeFormatted}",
            '------------------------------------',
            '',
        ];

        foreach ($locations as $idx => $loc) {
            $todayNew += $loc['todayNewReviews'];
            $totalReviews += $loc['totalReviews'];
            if ($loc['averageRating'] > 0) {
                $ratingSum += $loc['averageRating'];
                $ratedCount++;
            }

            $bracket = $loc['assignedStaffBracket'] ? ' '.$loc['assignedStaffBracket'] : '';
            $lines[] = '📍 '.($idx + 1).". *{$loc['title']}*{$bracket}";
            if (! empty($loc['assignedStaffPhone'])) {
                $lines[] = "📞 Phone: {$loc['assignedStaffPhone']}";
            }

            if ($hasTargetsConfigured) {
                $targetConf = GoogleBusinessController::resolveSavedTargetConfig(
                    $savedTargets,
                    (string) ($loc['id'] ?? ''),
                    $loc['v4Name'] ?? null
                );
                $targetForDay = is_array($targetConf) && isset($targetConf['dailyTargets'][$todayDayIdx])
                    ? (int) $targetConf['dailyTargets'][$todayDayIdx]
                    : 5;
                $deliveredForDay = is_array($targetConf) && ! empty($targetConf['isVerified'][$todayDayIdx])
                    ? (int) ($targetConf['verifiedReviews'][$todayDayIdx] ?? 0)
                    : (int) $loc['todayNewReviews'];
                $shortfallForDay = max(0, $targetForDay - $deliveredForDay);
                $combinedTarget += $targetForDay;
                $combinedDelivered += $deliveredForDay;
                $statusText = $shortfallForDay > 0 ? "⚠️ Shortfall: {$shortfallForDay}" : '✅ Target Met';
                $lines[] = "🎯 Target: {$targetForDay} | Delivered: {$deliveredForDay} | {$statusText}";
            }

            $lines[] = "New Reviews Today: {$loc['todayNewReviews']}";
            $lines[] = "Average Rating: {$loc['averageRating']}";
            $lines[] = "Yesterday: {$loc['beforeTodayReviews']} ➔ Today: {$loc['totalReviews']}";
            $lines[] = '';
        }

        $avgRating = $ratedCount > 0 ? number_format($ratingSum / $ratedCount, 1) : '5.0';

        if ($totalProfiles > 0) {
            $lines[] = '------------------------------------';
            $lines[] = '*Overall Summary:*';
            $lines[] = "Total Profiles: {$totalProfiles}";
            if ($hasTargetsConfigured) {
                $pct = $combinedTarget > 0 ? (int) round(($combinedDelivered / $combinedTarget) * 100) : 0;
                $lines[] = "🎯 Target Reviews: {$combinedTarget} | Delivered: {$combinedDelivered} ({$pct}% Target Met)";
            }
            $lines[] = "New Reviews Today: +{$todayNew}";
            $lines[] = "Combined Total Reviews: {$totalReviews}";
            $lines[] = "Average Rating: {$avgRating}";
            $lines[] = '';
            $lines[] = 'Note: Please share this Daily GBP Report in the WhatsApp group.';
        }

        return [
            'total_profiles' => $totalProfiles,
            'today_new' => $todayNew,
            'total_reviews' => $totalReviews,
            'avg_rating' => $avgRating,
            'report_text' => implode("\n", $lines),
        ];
    }
}
