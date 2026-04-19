<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AbTest extends Model
{
    protected $fillable = [
        'name',
        'campaign_id',
        'hypothesis',
        'variant_a',
        'variant_b',
        'status',
        'impressions_a',
        'impressions_b',
        'conversions_a',
        'conversions_b',
        'started_at',
        'ended_at',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }
}
