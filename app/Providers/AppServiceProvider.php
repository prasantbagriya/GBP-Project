<?php

namespace App\Providers;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        if (app()->environment('production') && PHP_OS_FAMILY !== 'Windows') {
            URL::forceScheme('https');
        }

        Http::globalOptions([
            'verify' => app()->environment('production') && PHP_OS_FAMILY !== 'Windows',
            'timeout' => 15,
            'connect_timeout' => 5,
        ]);

        $frameworkDirs = [
            storage_path('framework/sessions'),
            storage_path('framework/views'),
            storage_path('framework/cache/data'),
            storage_path('framework/cache/locks'),
            storage_path('app/public'),
            storage_path('logs'),
        ];
        foreach ($frameworkDirs as $dir) {
            if (! is_dir($dir)) {
                @mkdir($dir, 0775, true);
            }
        }
    }
}
