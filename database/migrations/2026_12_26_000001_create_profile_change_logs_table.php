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
        if (! Schema::hasTable('profile_change_logs')) {
            Schema::create('profile_change_logs', function (Blueprint $table) {
                $table->id();
                $table->string('location_name')->index();
                $table->string('v4_name')->nullable();
                $table->string('title');
                $table->date('business_date')->index();
                $table->dateTime('changed_at')->index();
                $table->string('change_type', 40)->index();
                $table->decimal('previous_rating', 3, 1)->nullable();
                $table->decimal('new_rating', 3, 1)->nullable();
                $table->decimal('rating_delta', 4, 1)->default(0.0);
                $table->integer('previous_total_reviews')->nullable();
                $table->integer('new_total_reviews')->default(0);
                $table->integer('reviews_delta')->default(0);
                $table->integer('deleted_reviews_count')->default(0);
                $table->string('trigger_source', 50)->default('multi_profile_report');
                $table->json('meta')->nullable();
                $table->timestamps();

                $table->index(['location_name', 'changed_at']);
                $table->index(['business_date', 'change_type']);
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('profile_change_logs');
    }
};
