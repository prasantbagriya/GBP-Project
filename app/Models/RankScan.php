<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RankScan extends Model
{
    protected $fillable = [
        'business_id', 'grid_size', 'grid_spacing_meters', 'status', 'total_points',
        'completed_points', 'error_message', 'started_at', 'completed_at',
    ];

    protected function casts(): array
    {
        return ['started_at' => 'datetime', 'completed_at' => 'datetime'];
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(RankBusiness::class, 'business_id');
    }

    public function results(): HasMany
    {
        return $this->hasMany(RankResult::class, 'scan_id');
    }
}
