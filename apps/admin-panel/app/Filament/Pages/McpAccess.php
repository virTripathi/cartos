<?php

namespace App\Filament\Pages;

use App\Enums\AdminRole;
use App\Models\DemoMcpAudit;
use App\Support\CartosApiClient;
use BackedEnum;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Illuminate\Support\Facades\Auth;
use UnitEnum;

class McpAccess extends Page
{
    protected static string | BackedEnum | null $navigationIcon = 'heroicon-o-shield-check';

    protected static ?string $navigationLabel = 'MCP Access';

    protected static string | UnitEnum | null $navigationGroup = 'Mercury Control Plane';

    protected static ?int $navigationSort = 4;

    protected string $view = 'filament.pages.mcp-access';

    public string $apiKey = '';

    public string $oauthEmail = 'qa.user@cartos.local';

    public string $oauthPassword = 'Password12345!';

    public string $oauthClientId = 'cartos-dev';

    public string $oauthClientSecret = 'cartos-dev-secret';

    public string $oauthAudience = 'cartos-platform';

    public string $oauthScope = 'openid resources:* tools:* admin:* service:*';

    public string $oauthBearerToken = '';

    public array $oauthIntrospection = [];

    public string $newApiKeyScopes = 'resources:* tools:*';

    public string $newApiKeyName = 'ui-generated-demo-key';

    public array $lastChecks = [];

    public array $auditRows = [];

    public function mount(): void
    {
        $this->apiKey = (string) config('cartos.mcp_api_key', '');
        $this->loadAuditRows();
    }

    public function mintOauthToken(CartosApiClient $api): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot mint OAuth tokens.');

            return;
        }

        $login = $api->authLogin([
            'email' => trim($this->oauthEmail),
            'password' => $this->oauthPassword,
            'client_id' => trim($this->oauthClientId),
            'client_secret' => trim($this->oauthClientSecret),
            'audience' => trim($this->oauthAudience),
            'scope' => trim($this->oauthScope),
            'device_name' => 'admin-panel-mcp-access',
        ]);

        if (! $login['ok']) {
            $this->logAudit(
                mode: 'oauth',
                operation: 'auth.login',
                requiredScope: null,
                result: $login,
                requestPayload: ['email' => $this->oauthEmail, 'audience' => $this->oauthAudience, 'scope' => $this->oauthScope]
            );
            $this->notifyError($login['error'] ?? 'Failed to mint OAuth token.');

            return;
        }

        $this->oauthBearerToken = (string) ($login['data']['access_token'] ?? '');
        $this->logAudit(
            mode: 'oauth',
            operation: 'auth.login',
            requiredScope: null,
            result: $login,
            requestPayload: ['email' => $this->oauthEmail, 'audience' => $this->oauthAudience, 'scope' => $this->oauthScope]
        );
        $this->notifySuccess('OAuth token minted successfully.');
    }

    public function introspectOauthToken(CartosApiClient $api): void
    {
        if (trim($this->oauthBearerToken) === '') {
            $this->notifyError('Paste or mint an OAuth bearer token first.');

            return;
        }

        $introspection = $api->authIntrospect(trim($this->oauthBearerToken));
        $this->oauthIntrospection = $introspection['data'] ?? [];
        $this->logAudit(
            mode: 'oauth',
            operation: 'auth.introspect',
            requiredScope: null,
            result: $introspection,
            requestPayload: ['token' => '[redacted]']
        );

        if (! $introspection['ok']) {
            $this->notifyError($introspection['error'] ?? 'Token introspection failed.');

            return;
        }

        $this->notifySuccess('Token introspection complete.');
    }

    public function createScopedApiKey(CartosApiClient $api): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot create MCP API keys.');

            return;
        }
        if (trim($this->oauthBearerToken) === '') {
            $this->notifyError('OAuth bearer token is required to create API keys.');

            return;
        }

        $scopes = collect(explode(' ', trim($this->newApiKeyScopes)))
            ->map(fn (string $scope): string => trim($scope))
            ->filter()
            ->values()
            ->all();

        $response = $api->mcpCreateApiKeyWithBearer(
            [
                'name' => trim($this->newApiKeyName) ?: 'ui-generated-demo-key',
                'scopes' => $scopes === [] ? ['resources:*'] : $scopes,
            ],
            trim($this->oauthBearerToken),
        );

        $this->logAudit(
            mode: 'oauth',
            operation: 'mcp.keys.create',
            requiredScope: 'admin:*',
            result: $response,
            requestPayload: ['name' => $this->newApiKeyName, 'scopes' => $scopes]
        );

        if (! $response['ok']) {
            $this->notifyError($response['error'] ?? 'Failed to create API key.');

            return;
        }

        $key = (string) ($response['data']['key'] ?? '');
        if ($key !== '') {
            $this->apiKey = $key;
        }
        $this->notifySuccess('Scoped MCP API key created. Save it now.');
    }

    public function runApiKeyChecks(CartosApiClient $api): void
    {
        if (trim($this->apiKey) === '') {
            $this->notifyError('Provide an MCP API key first.');

            return;
        }

        $checks = [
            ['operation' => 'mcp.discovery', 'scope' => null, 'fn' => fn () => $api->mcpDiscovery()],
            ['operation' => 'mcp.analytics', 'scope' => 'resources:analytics:read', 'fn' => fn () => $api->mcpAnalyticsWithApiKey(trim($this->apiKey))],
            ['operation' => 'mcp.resource.analytics', 'scope' => 'resources:*', 'fn' => fn () => $api->mcpResourceWithApiKey('analytics', trim($this->apiKey))],
            ['operation' => 'mcp.resource.campaigns', 'scope' => 'resources:*', 'fn' => fn () => $api->mcpResourceWithApiKey('campaigns', trim($this->apiKey))],
        ];

        $this->lastChecks = [];
        foreach ($checks as $check) {
            $result = $check['fn']();
            $this->lastChecks[] = [
                'mode' => 'apiKey',
                'operation' => $check['operation'],
                'requiredScope' => $check['scope'],
                'ok' => $result['ok'],
                'status' => $result['status'] ?? 0,
                'error' => $result['error'] ?? null,
            ];
            $this->logAudit('apiKey', $check['operation'], $check['scope'], $result, ['apiKey' => '[redacted]']);
        }

        $this->notifySuccess('API key checks completed.');
    }

    public function runOAuthChecks(CartosApiClient $api): void
    {
        if (trim($this->oauthBearerToken) === '') {
            $this->notifyError('Paste or mint an OAuth bearer token first.');

            return;
        }

        $checks = [
            ['operation' => 'mcp.discovery', 'scope' => null, 'fn' => fn () => $api->mcpDiscovery()],
            ['operation' => 'mcp.analytics', 'scope' => 'resources:analytics:read', 'fn' => fn () => $api->mcpAnalyticsWithBearer(trim($this->oauthBearerToken))],
            ['operation' => 'mcp.resource.analytics', 'scope' => 'resources:*', 'fn' => fn () => $api->mcpResourceWithBearer('analytics', trim($this->oauthBearerToken))],
            ['operation' => 'mcp.resource.events', 'scope' => 'resources:*', 'fn' => fn () => $api->mcpResourceWithBearer('events', trim($this->oauthBearerToken))],
        ];

        $this->lastChecks = [];
        foreach ($checks as $check) {
            $result = $check['fn']();
            $this->lastChecks[] = [
                'mode' => 'oauth',
                'operation' => $check['operation'],
                'requiredScope' => $check['scope'],
                'ok' => $result['ok'],
                'status' => $result['status'] ?? 0,
                'error' => $result['error'] ?? null,
            ];
            $this->logAudit('oauth', $check['operation'], $check['scope'], $result, ['bearer' => '[redacted]']);
        }

        $this->notifySuccess('OAuth checks completed.');
    }

    private function loadAuditRows(): void
    {
        $this->auditRows = DemoMcpAudit::query()->latest('id')->limit(50)->get()->toArray();
    }

    private function logAudit(
        string $mode,
        string $operation,
        ?string $requiredScope,
        array $result,
        array $requestPayload
    ): void {
        DemoMcpAudit::query()->create([
            'mode' => $mode,
            'operation' => $operation,
            'required_scope' => $requiredScope,
            'status' => $result['ok'] ? 'success' : 'failure',
            'http_status' => (int) ($result['status'] ?? 0),
            'ok' => (bool) ($result['ok'] ?? false),
            'message' => $result['error'] ?? null,
            'request_payload' => $requestPayload,
            'response_payload' => $result['data'] ?? [],
            'created_by_user_id' => Auth::id(),
        ]);
        $this->loadAuditRows();
    }

    private function role(): AdminRole
    {
        $role = Auth::user()?->role;

        return $role instanceof AdminRole ? $role : AdminRole::Viewer;
    }

    private function notifyError(string $message): void
    {
        Notification::make()->title($message)->danger()->send();
    }

    private function notifySuccess(string $message): void
    {
        Notification::make()->title($message)->success()->send();
    }
}
