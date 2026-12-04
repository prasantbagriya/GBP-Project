<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('map_rank_campaigns', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('location_name')->nullable()->index();
            $table->string('business_name');
            $table->string('place_id')->nullable();
            $table->string('keyword');
            $table->decimal('center_lat', 10, 7);
            $table->decimal('center_lng', 10, 7);
            $table->unsignedTinyInteger('grid_size')->default(3);
            $table->decimal('radius_km', 6, 2)->default(5.00);
            $table->string('status', 20)->default('active');
            $table->timestamp('last_scanned_at')->nullable();
            $table->decimal('last_avg_rank', 5, 2)->nullable();
            $table->decimal('last_top3_pct', 5, 2)->nullable();
            $table->decimal('last_solv_score', 5, 2)->nullable();
            $table->timestamps();
        });

        Schema::create('map_rank_scans', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('campaign_id')->constrained('map_rank_campaigns')->cascadeOnDelete();
            $table->foreignId('triggered_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 20)->default('pending');
            $table->unsignedTinyInteger('grid_size');
            $table->decimal('radius_km', 6, 2);
            $table->unsignedInteger('total_points')->default(0);
            $table->unsignedInteger('completed_points')->default(0);
            $table->decimal('avg_rank', 5, 2)->nullable();
            $table->unsignedInteger('top3_count')->default(0);
            $table->decimal('top3_pct', 5, 2)->nullable();
            $table->decimal('solv_score', 5, 2)->nullable();
            $table->text('error_message')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('map_rank_grid_points', function (Blueprint $table) {
            $table->id();
            $table->foreignId('scan_id')->constrained('map_rank_scans')->cascadeOnDelete();
            $table->unsignedTinyInteger('row_idx');
            $table->unsignedTinyInteger('col_idx');
            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);
            $table->unsignedSmallInteger('rank')->nullable();
            $table->string('matched_title')->nullable();
            $table->decimal('matched_rating', 3, 1)->nullable();
            $table->unsignedInteger('matched_reviews')->nullable();
            $table->json('competitors')->nullable();
            $table->timestamp('scanned_at')->nullable();
            $table->timestamps();

            $table->index(['scan_id', 'row_idx', 'col_idx']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('map_rank_grid_points');
        Schema::dropIfExists('map_rank_scans');
        Schema::dropIfExists('map_rank_campaigns');
    }
};
