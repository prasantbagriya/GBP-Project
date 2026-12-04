<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class MapRankCampaign extends Model
{
    protected $fillable = [
        'uuid',
        'user_id',
        'location_name',
        'business_name',
        'place_id',
        'keyword',
        'center_lat',
        'center_lng',
        'grid_size',
        'radius_km',
        'status',
        'last_scanned_at',
        'last_avg_rank',
        'last_top3_pct',
        'last_solv_score',
    ];

    protected function casts(): array
    {
        return [
            'center_lat' => 'float',
            'center_lng' => 'float',
            'grid_size' => 'integer',
            'radius_km' => 'float',
            'last_scanned_at' => 'datetime',
            'last_avg_rank' => 'float',
            'last_top3_pct' => 'float',
            'last_solv_score' => 'float',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $model): void {
            if (empty($model->uuid)) {
                $model->uuid = 'mrk_'.Str::lower(Str::random(12));
            }
        });
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function scans(): HasMany
    {
        return $this->hasMany(MapRankScan::class, 'campaign_id')->latest('id');
    }
}
