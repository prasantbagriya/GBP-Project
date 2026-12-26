<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Auto-clean temporary GBP post uploads older than 24 hours
Schedule::call(function () {
    $dir = public_path('uploads/posts');
    if (File::exists($dir)) {
        $expireTime = time() - (24 * 3600);
        foreach (File::files($dir) as $file) {
            if (! in_array($file->getFilename(), ['.gitignore', '.htaccess'], true) && $file->getMTime() < $expireTime) {
                @unlink($file->getRealPath());
            }
        }
    }
})->daily()->name('cleanup-gbp-uploads');

// Daily maintenance: Prune stale disk cache files older than 90 days (never touches tokens)
Schedule::call(function () {
    $dir = storage_path('app/gbp_data');
    if (File::isDirectory($dir)) {
        $expireTime = time() - (90 * 86400);
        foreach (File::files($dir) as $file) {
            if (! in_array($file->getFilename(), ['.gitignore', '.htaccess'], true) && $file->getMTime() < $expireTime) {
                @unlink($file->getRealPath());
            }
        }
    }
})->daily()->name('cleanup-stale-gbp-cache');

// Automated daily database & token backup with 7-day retention
Schedule::command('gbp:backup --retention=7')->daily()->at('03:00')->name('daily-gbp-backup');

// Auto-reply to new incoming reviews every 15 minutes for profiles with auto-reply enabled
Schedule::command('gbp:auto-reply')
    ->everyFifteenMinutes()
    ->withoutOverlapping()
    ->runInBackground()
    ->name('gbp-auto-reply-reviews');

// Sync live multi-profile review counts and record timestamped rating/drop changes hourly
Schedule::command('gbp:sync-daily-report')
    ->hourly()
    ->timezone('Asia/Kolkata')
    ->withoutOverlapping()
    ->runInBackground()
    ->name('gbp-hourly-report-sync');

// Send Firebase push notifications with the English daily GBP report & group-share reminder around 12:00 PM and 5:00 PM IST
// Using a 30-minute window with --scheduled idempotency ensures */15 server crons never skip the notification due to minute drift
Schedule::command('gbp:send-daily-report-notification --slot=midday --scheduled')
    ->everyFifteenMinutes()
    ->between('11:55', '12:25')
    ->timezone('Asia/Kolkata')
    ->withoutOverlapping()
    ->name('fcm-daily-report-12pm');

Schedule::command('gbp:send-daily-report-notification --slot=evening --scheduled')
    ->everyFifteenMinutes()
    ->between('16:55', '17:25')
    ->timezone('Asia/Kolkata')
    ->withoutOverlapping()
    ->name('fcm-daily-report-5pm');
