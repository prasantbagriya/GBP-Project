<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rank_clients', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('owner_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('name');
            $table->string('contact_name')->nullable();
            $table->string('email')->nullable();
            $table->string('phone', 40)->nullable();
            $table->timestamps();
            $table->index(['owner_user_id', 'name']);
        });

        Schema::create('rank_businesses', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('client_id')->constrained('rank_clients')->cascadeOnDelete();
            $table->string('business_name');
            $table->string('gbp_location_name')->nullable();
            $table->string('google_place_id')->nullable()->index();
            $table->string('google_cid')->nullable()->index();
            $table->text('address')->nullable();
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->string('language_code', 10)->default('en');
            $table->string('country_code', 2)->default('IN');
            $table->timestamps();
        });

        Schema::create('rank_keywords', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('business_id')->constrained('rank_businesses')->cascadeOnDelete();
            $table->string('keyword');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['business_id', 'keyword']);
        });

        Schema::create('rank_scans', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('business_id')->constrained('rank_businesses')->cascadeOnDelete();
            $table->unsignedTinyInteger('grid_size')->default(3);
            $table->unsignedSmallInteger('grid_spacing_meters')->default(1000);
            $table->string('status')->default('queued')->index();
            $table->unsignedInteger('total_points')->default(0);
            $table->unsignedInteger('completed_points')->default(0);
            $table->text('error_message')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('rank_results', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('scan_id')->constrained('rank_scans')->cascadeOnDelete();
            $table->foreignId('keyword_id')->constrained('rank_keywords')->cascadeOnDelete();
            $table->unsignedTinyInteger('grid_index');
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->unsignedSmallInteger('rank_position')->nullable();
            $table->boolean('is_found')->default(false);
            $table->string('matched_place_id')->nullable();
            $table->string('matched_cid')->nullable();
            $table->json('top_results')->nullable();
            $table->timestamps();
            $table->unique(['scan_id', 'keyword_id', 'grid_index'], 'rank_results_scan_keyword_grid_unique');
            $table->index(['keyword_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rank_results');
        Schema::dropIfExists('rank_scans');
        Schema::dropIfExists('rank_keywords');
        Schema::dropIfExists('rank_businesses');
        Schema::dropIfExists('rank_clients');
    }
};
