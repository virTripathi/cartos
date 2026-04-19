<?php

use Illuminate\Support\Facades\Route;

Route::get('/__cartos/health', function () {
    return response()->json(['ok' => true, 'service' => '@cartos/admin-panel']);
});

Route::get('/', function () {
    return view('welcome');
});
