<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AlertRule extends Model
{
    protected $fillable = [
        'rule_key',
        'label',
        'warning_threshold',
        'critical_threshold',
        'enabled',
    ];

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'warning_threshold' => 'float',
            'critical_threshold' => 'float',
        ];
    }
}
