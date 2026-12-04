<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RankKeyword extends Model
{
    protected $fillable = ['business_id', 'keyword', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(RankBusiness::class, 'business_id');
    }

    public function results(): HasMany
    {
        return $this->hasMany(RankResult::class, 'keyword_id');
    }
}
