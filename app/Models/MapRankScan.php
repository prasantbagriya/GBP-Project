<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class MapRankScan extends Model
{
    protected $fillable = [
        'uuid',
        'campaign_id',
        'triggered_by_user_id',
        'status',
        'grid_size',
        'radius_km',
        'total_points',
        'completed_points',
        'avg_rank',
        'top3_count',
        'top3_pct',
        'solv_score',
        'error_message',
        'started_at',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'grid_size' => 'integer',
            'radius_km' => 'float',
            'total_points' => 'integer',
            'completed_points' => 'integer',
            'avg_rank' => 'float',
            'top3_count' => 'integer',
            'top3_pct' => 'float',
            'solv_score' => 'float',
            'started_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (self $model): void {
            if (empty($model->uuid)) {
                $model->uuid = 'scn_'.Str::lower(Str::random(12));
            }
        });
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(MapRankCampaign::class, 'campaign_id');
    }

    public function triggeredBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'triggered_by_user_id');
    }

    public function gridPoints(): HasMany
    {
        return $this->hasMany(MapRankGridPoint::class, 'scan_id')
            ->orderBy('row_idx')
            ->orderBy('col_idx');
    }
}
