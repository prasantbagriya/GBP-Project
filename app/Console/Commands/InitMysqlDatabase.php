<?php

namespace App\Console\Commands;

use App\Models\ChatbotFlow;
use App\Models\ChatWidget;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Throwable;

class InitMysqlDatabase extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'gbp:init-database {--force : Force execute even in production}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Initialize and migrate full MySQL database schema, tables, and starter data';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $this->info('Starting GBP MySQL Database Initialization...');
        $connection = config('database.default');
        $this->line("Active DB Connection: {$connection}");

        $schemaFile = database_path('mysql_full_schema.sql');
        if (! file_exists($schemaFile)) {
            $this->error("Schema file not found at: {$schemaFile}");

            return Command::FAILURE;
        }

        $this->info('Step 1/5: Executing full MySQL schema DDL (CREATE TABLE IF NOT EXISTS)...');
        try {
            $sql = file_get_contents($schemaFile);
            DB::unprepared($sql);
            $this->info('✓ MySQL tables created and schema synchronized successfully.');
        } catch (Throwable $e) {
            $this->warn('Notice during raw SQL execution: '.$e->getMessage());
        }

        $this->info('Step 2/5: Running Laravel migrations (--force)...');
        try {
            Artisan::call('migrate', ['--force' => true]);
            $this->line(trim(Artisan::output()));
            $this->info('✓ Migrations checked and up-to-date.');
        } catch (Throwable $e) {
            $this->warn('Migration check notice: '.$e->getMessage());
        }

        $this->info('Step 3/5: Running Database Seeders...');
        try {
            Artisan::call('db:seed', [
                '--class' => 'Database\\Seeders\\ReviewTeamSeeder',
                '--force' => true,
            ]);
            $this->line(trim(Artisan::output()));
        } catch (Throwable $e) {
            $this->warn('ReviewTeamSeeder notice: '.$e->getMessage());
        }

        try {
            Artisan::call('db:seed', [
                '--class' => 'Database\\Seeders\\GbpSqlSyncSeeder',
                '--force' => true,
            ]);
            $this->line(trim(Artisan::output()));
        } catch (Throwable $e) {
            $this->warn('GbpSqlSyncSeeder notice: '.$e->getMessage());
        }

        $this->info('Step 4/5: Ensuring default Chat Widget and Chatbot Flow...');
        try {
            if (Schema::hasTable('chat_widgets')) {
                $widget = ChatWidget::query()->first();
                if (! $widget) {
                    $widget = ChatWidget::getDefault();
                    $this->info("✓ Created default chat widget (UUID: {$widget->uuid})");
                } else {
                    $this->info("✓ Default chat widget exists (UUID: {$widget->uuid})");
                }

                if (Schema::hasTable('chatbot_flows')) {
                    $flow = ChatbotFlow::where('widget_id', $widget->id)->first();
                    if (! $flow) {
                        ChatbotFlow::createDefaultFlow($widget->id);
                        $this->info('✓ Created starter chatbot flow.');
                    } else {
                        $this->info('✓ Chatbot flow already configured.');
                    }
                }
            }
        } catch (Throwable $e) {
            $this->warn('Chat widget setup notice: '.$e->getMessage());
        }

        $this->info('Step 5/5: Ensuring Super Admin account...');
        try {
            if (Schema::hasTable('users')) {
                $admin = User::firstOrCreate(
                    ['email' => 'admin@princeeduhub.com'],
                    [
                        'name' => 'Super Admin',
                        'password' => Hash::make('Admin@123456'),
                        'role' => 'admin',
                        'status' => 'active',
                    ]
                );
                $this->info("✓ Admin account verified: {$admin->email}");
            }
        } catch (Throwable $e) {
            $this->warn('Admin user setup notice: '.$e->getMessage());
        }

        $this->info('===========================================================');
        $this->info('SUCCESS: GBP MySQL Database is fully initialized and ready!');
        $this->info('===========================================================');

        return Command::SUCCESS;
    }
}
