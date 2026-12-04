<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MapRankGridPoint extends Model
{
    protected $fillable = [
        'scan_id',
        'row_idx',
        'col_idx',
        'lat',
        'lng',
        'rank',
        'matched_title',
        'matched_rating',
        'matched_reviews',
        'competitors',
        'scanned_at',
    ];

    protected function casts(): array
    {
        return [
            'row_idx' => 'integer',
            'col_idx' => 'integer',
            'lat' => 'float',
            'lng' => 'float',
            'rank' => 'integer',
            'matched_rating' => 'float',
            'matched_reviews' => 'integer',
            'competitors' => 'array',
            'scanned_at' => 'datetime',
        ];
    }

    public function scan(): BelongsTo
    {
        return $this->belongsTo(MapRankScan::class, 'scan_id');
    }
}
