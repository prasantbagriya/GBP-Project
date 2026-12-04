<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RankResult extends Model
{
    protected $fillable = [
        'scan_id', 'keyword_id', 'grid_index', 'latitude', 'longitude',
        'rank_position', 'is_found', 'matched_place_id', 'matched_cid', 'top_results',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'is_found' => 'boolean',
            'top_results' => 'array',
        ];
    }

    public function scan(): BelongsTo
    {
        return $this->belongsTo(RankScan::class, 'scan_id');
    }

    public function keyword(): BelongsTo
    {
        return $this->belongsTo(RankKeyword::class, 'keyword_id');
    }
}
