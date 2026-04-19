<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DemoChannelDispatch extends Model
{
    protected $fillable = [
        'demo_product_event_id',
        'campaign_id',
        'channel',
        'recipient',
        'status',
        'message_id',
        'headline',
        'body',
        'cta',
        'provider_message_id',
        'attempts',
        'last_error',
        'payload',
        'response',
        'created_by_user_id',
    ];

    protected function casts(): array
    {
        return [
            'payload' => 'array',
            'response' => 'array',
        ];
    }
}
