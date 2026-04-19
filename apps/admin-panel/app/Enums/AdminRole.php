<?php

namespace App\Enums;

enum AdminRole: string
{
    case Admin = 'admin';
    case Analyst = 'analyst';
    case Viewer = 'viewer';

    public function canOperate(): bool
    {
        return $this === self::Admin || $this === self::Analyst;
    }

    public function canAccessPanel(): bool
    {
        return in_array($this, [self::Admin, self::Analyst, self::Viewer], true);
    }
}
