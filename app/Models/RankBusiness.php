<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RankBusiness extends Model
{
    protected $fillable = [
        'client_id', 'business_name', 'gbp_location_name', 'google_place_id',
        'google_cid', 'address', 'latitude', 'longitude', 'language_code', 'country_code',
    ];

    protected function casts(): array
    {
        return ['latitude' => 'float', 'longitude' => 'float'];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(RankClient::class, 'client_id');
    }

    public function keywords(): HasMany
    {
        return $this->hasMany(RankKeyword::class, 'business_id');
    }

    public function scans(): HasMany
    {
        return $this->hasMany(RankScan::class, 'business_id');
    }
}
