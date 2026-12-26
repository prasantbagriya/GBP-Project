<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProfileChangeLog extends Model
{
    protected $fillable = [
        'location_name',
        'v4_name',
        'title',
        'business_date',
        'changed_at',
        'change_type',
        'previous_rating',
        'new_rating',
        'rating_delta',
        'previous_total_reviews',
        'new_total_reviews',
        'reviews_delta',
        'deleted_reviews_count',
        'trigger_source',
        'meta',
    ];

    protected function casts(): array
    {
        return [
            'business_date' => 'date',
            'changed_at' => 'datetime',
            'previous_rating' => 'float',
            'new_rating' => 'float',
            'rating_delta' => 'float',
            'previous_total_reviews' => 'integer',
            'new_total_reviews' => 'integer',
            'reviews_delta' => 'integer',
            'deleted_reviews_count' => 'integer',
            'meta' => 'array',
        ];
    }
}
