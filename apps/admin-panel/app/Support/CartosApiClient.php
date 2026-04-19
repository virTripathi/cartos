<?php

namespace App\Support;

use Illuminate\Support\Facades\Http;

class CartosApiClient
{
    public function campaigns(): array
    {
        return $this->getJson(
            sprintf('%s/__cartos/campaigns', config('cartos.ai_engine_base_url')),
            $this->aiHeaders('viewer'),
        );
    }

    public function workflows(): array
    {
        return $this->getJson(
            sprintf('%s/__cartos/workflows', config('cartos.ai_engine_base_url')),
            $this->aiHeaders('viewer'),
        );
    }

    public function workflowHistory(string $executionId): array
    {
        return $this->getJson(
            sprintf('%s/__cartos/workflows/%s', config('cartos.event_engine_base_url'), urlencode($executionId)),
        );
    }

    public function triggerWorkflow(array $event): array
    {
        return $this->postJson(
            sprintf('%s/webhooks/commerce', config('cartos.event_engine_base_url')),
            $event,
        );
    }

    public function createProduct(array $payload): array
    {
        return $this->postJson(
            sprintf('%s/__cartos/products', config('cartos.commerce_core_base_url', 'http://127.0.0.1:9000')),
            $payload,
        );
    }

    public function transactions(): array
    {
        return $this->getJson(sprintf('%s/transactions', config('cartos.payments_base_url')));
    }

    public function usageSummary(): array
    {
        return $this->getJson(sprintf('%s/usage/summary', config('cartos.payments_base_url')));
    }

    public function createRefund(array $payload): array
    {
        return $this->postJson(sprintf('%s/refunds', config('cartos.payments_base_url')), $payload);
    }

    public function mcpAnalytics(): array
    {
        return $this->getJson(
            sprintf('%s/__cartos/analytics', config('cartos.mcp_base_url')),
            ['x-cartos-api-key' => config('cartos.mcp_api_key')],
        );
    }

    public function generateCampaign(array $payload): array
    {
        return $this->postJson(
            sprintf('%s/__cartos/campaigns/generate', config('cartos.ai_engine_base_url')),
            $payload,
            $this->aiHeaders('analyst'),
        );
    }

    public function sendMessage(array $payload): array
    {
        return $this->postJson(
            sprintf('%s/messages/send', config('cartos.messaging_base_url')),
            $payload,
        );
    }

    public function messageStatus(string $messageId): array
    {
        return $this->getJson(
            sprintf('%s/messages/%s', config('cartos.messaging_base_url'), urlencode($messageId)),
        );
    }

    public function replayMessage(string $messageId): array
    {
        return $this->postJson(
            sprintf('%s/messages/%s/replay', config('cartos.messaging_base_url'), urlencode($messageId)),
            [],
        );
    }

    public function messagingChannelsConfig(): array
    {
        return $this->getJson(
            sprintf('%s/channels/config', config('cartos.messaging_base_url')),
            ['x-cartos-auth-token' => config('cartos.ai_dashboard_token')],
        );
    }

    public function authLogin(array $payload): array
    {
        return $this->postJson(
            sprintf('%s/auth/login', config('cartos.auth_base_url')),
            $payload,
        );
    }

    public function authIntrospect(string $token): array
    {
        return $this->postJson(
            sprintf('%s/oauth/introspect', config('cartos.auth_base_url')),
            ['token' => $token],
        );
    }

    public function mcpDiscovery(): array
    {
        return $this->getJson(sprintf('%s/__cartos/discovery', config('cartos.mcp_base_url')));
    }

    public function mcpAnalyticsWithApiKey(string $apiKey): array
    {
        return $this->getJson(
            sprintf('%s/__cartos/analytics', config('cartos.mcp_base_url')),
            ['x-cartos-api-key' => $apiKey],
        );
    }

    public function mcpAnalyticsWithBearer(string $bearerToken): array
    {
        return $this->getJson(
            sprintf('%s/__cartos/analytics', config('cartos.mcp_base_url')),
            ['authorization' => 'Bearer '.$bearerToken],
        );
    }

    public function mcpResourceWithApiKey(string $resourceName, string $apiKey): array
    {
        return $this->getJson(
            sprintf('%s/__cartos/resources/%s', config('cartos.mcp_base_url'), urlencode($resourceName)),
            ['x-cartos-api-key' => $apiKey],
        );
    }

    public function mcpResourceWithBearer(string $resourceName, string $bearerToken): array
    {
        return $this->getJson(
            sprintf('%s/__cartos/resources/%s', config('cartos.mcp_base_url'), urlencode($resourceName)),
            ['authorization' => 'Bearer '.$bearerToken],
        );
    }

    public function mcpCreateApiKeyWithBearer(array $payload, string $bearerToken): array
    {
        return $this->postJson(
            sprintf('%s/__cartos/keys', config('cartos.mcp_base_url')),
            $payload,
            ['authorization' => 'Bearer '.$bearerToken],
        );
    }

    public function healthOverview(): array
    {
        return [
            'event-engine' => $this->getJson(sprintf('%s/__cartos/health', config('cartos.event_engine_base_url'))),
            'ai-engine' => $this->getJson(
                sprintf('%s/__cartos/health', config('cartos.ai_engine_base_url')),
                $this->aiHeaders('viewer'),
            ),
            'payments' => $this->getJson(sprintf('%s/__cartos/health', config('cartos.payments_base_url'))),
            'mcp-server' => $this->getJson(
                sprintf('%s/__cartos/health', config('cartos.mcp_base_url')),
                ['x-cartos-api-key' => config('cartos.mcp_api_key')],
            ),
            'auth-server' => $this->getJson(sprintf('%s/__cartos/health', config('cartos.auth_base_url'))),
        ];
    }

    private function aiHeaders(string $role): array
    {
        return [
            'x-cartos-auth-token' => config('cartos.ai_dashboard_token'),
            'x-cartos-role' => $role,
        ];
    }

    private function getJson(string $url, array $headers = []): array
    {
        try {
            $response = Http::timeout(8)->acceptJson()->withHeaders($headers)->get($url);
            if (! $response->successful()) {
                return [
                    'ok' => false,
                    'status' => $response->status(),
                    'error' => sprintf('GET %s failed (%d)', $url, $response->status()),
                    'data' => [],
                ];
            }

            return [
                'ok' => true,
                'status' => $response->status(),
                'data' => $response->json(),
            ];
        } catch (\Throwable $exception) {
            return [
                'ok' => false,
                'status' => 0,
                'error' => $exception->getMessage(),
                'data' => [],
            ];
        }
    }

    private function postJson(string $url, array $payload, array $headers = []): array
    {
        try {
            $response = Http::timeout(8)->acceptJson()->withHeaders($headers)->post($url, $payload);
            if (! $response->successful()) {
                return [
                    'ok' => false,
                    'status' => $response->status(),
                    'error' => sprintf('POST %s failed (%d)', $url, $response->status()),
                    'data' => $response->json(),
                ];
            }

            return [
                'ok' => true,
                'status' => $response->status(),
                'data' => $response->json(),
            ];
        } catch (\Throwable $exception) {
            return [
                'ok' => false,
                'status' => 0,
                'error' => $exception->getMessage(),
                'data' => [],
            ];
        }
    }
}
