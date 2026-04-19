<?php

return [
    'commerce_core_base_url' => env('CARTOS_COMMERCE_CORE_URL', 'http://127.0.0.1:9000'),
    'event_engine_base_url' => env('CARTOS_EVENT_ENGINE_URL', 'http://127.0.0.1:3001'),
    'ai_engine_base_url' => env('CARTOS_AI_ENGINE_URL', 'http://127.0.0.1:3002'),
    'payments_base_url' => env('CARTOS_PAYMENTS_URL', 'http://127.0.0.1:3004'),
    'messaging_base_url' => env('CARTOS_MESSAGING_URL', 'http://127.0.0.1:3003'),
    'auth_base_url' => env('CARTOS_AUTH_URL', 'http://127.0.0.1:3005'),
    'mcp_base_url' => env('CARTOS_MCP_URL', 'http://127.0.0.1:3006'),
    'ai_dashboard_token' => env('CARTOS_AI_DASHBOARD_TOKEN', 'cartos-dev-token'),
    'mcp_api_key' => env('CARTOS_MCP_API_KEY', ''),
];
