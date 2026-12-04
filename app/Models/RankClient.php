<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RankClient extends Model
{
    protected $fillable = ['owner_user_id', 'name', 'contact_name', 'email', 'phone'];

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id');
    }

    public function businesses(): HasMany
    {
        return $this->hasMany(RankBusiness::class, 'client_id');
    }
}
