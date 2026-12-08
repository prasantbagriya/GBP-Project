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
        Schema::table('map_rank_scans', function (Blueprint $table) {
            $table->index(['status', 'id'], 'idx_map_rank_scans_status_id');
            $table->index(['campaign_id', 'id'], 'idx_map_rank_scans_campaign_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('map_rank_scans', function (Blueprint $table) {
            $table->dropIndex('idx_map_rank_scans_status_id');
            $table->dropIndex('idx_map_rank_scans_campaign_id');
        });
    }
};
