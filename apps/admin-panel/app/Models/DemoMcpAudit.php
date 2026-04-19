<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DemoMcpAudit extends Model
{
    protected $fillable = [
        'mode',
        'operation',
        'required_scope',
        'status',
        'http_status',
        'ok',
        'message',
        'request_payload',
        'response_payload',
        'created_by_user_id',
    ];

    protected function casts(): array
    {
        return [
            'ok' => 'boolean',
            'request_payload' => 'array',
            'response_payload' => 'array',
        ];
    }
}
