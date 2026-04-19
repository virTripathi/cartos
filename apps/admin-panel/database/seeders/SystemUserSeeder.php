<?php

namespace Database\Seeders;

use App\Enums\AdminRole;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class SystemUserSeeder extends Seeder
{
    /**
     * Seed the system operator account for Filament / admin login.
     *
     * Password: set SYSTEM_USER_PASSWORD in .env (defaults to "password" for local only).
     */
    public function run(): void
    {
        $plain = env('SYSTEM_USER_PASSWORD', 'password');

        User::updateOrCreate(
            ['email' => 'system@mercury.ai'],
            [
                'name' => 'Mercury System',
                'password' => Hash::make($plain),
                'role' => AdminRole::Admin->value,
                'email_verified_at' => now(),
            ],
        );
    }
}
