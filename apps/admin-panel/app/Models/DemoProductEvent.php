<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DemoProductEvent extends Model
{
    protected $fillable = [
        'request_fingerprint',
        'idempotency_key',
        'event_type',
        'product_id',
        'product_title',
        'product_handle',
        'sku',
        'price_minor',
        'channel_intent',
        'status',
        'duplicate',
        'trigger_response',
        'error_message',
        'created_by_user_id',
    ];

    protected function casts(): array
    {
        return [
            'duplicate' => 'boolean',
            'trigger_response' => 'array',
        ];
    }
}
