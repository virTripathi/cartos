<?php

namespace App\Filament\Pages;

use App\Enums\AdminRole;
use App\Models\AbTest;
use App\Models\AlertRule;
use App\Support\CartosApiClient;
use BackedEnum;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Illuminate\Support\Facades\Auth;
use UnitEnum;
use Illuminate\Support\Facades\Log;

class OperationsCenter extends Page
{
    protected static string | BackedEnum | null $navigationIcon = 'heroicon-o-presentation-chart-line';

    protected static ?string $navigationLabel = 'SCRUM-11 Operations Center';

    protected static string | UnitEnum | null $navigationGroup = 'Mercury Control Plane';

    protected static ?int $navigationSort = 1;

    protected string $view = 'filament.pages.scrum11-operations-center';

    public array $campaignSummary = [];

    public array $workflowSummary = [];

    public array $revenueSummary = [];

    public array $aiSummary = [];

    public array $mcpSummary = [];

    public array $roiSummary = [];

    public array $health = [];

    public array $campaigns = [];

    public array $transactions = [];

    public array $usageEvents = [];

    public array $workflowHistoryItems = [];

    public string $historyExecutionId = '';

    public string $triggerType = 'product.created';

    public string $triggerProductId = '';

    public string $triggerProductTitle = '';

    public string $triggerVariantId = '';

    public string $triggerVariantProductId = '';

    public string $triggerVariantSku = '';

    public string $refundTransactionId = '';

    public string $refundAmount = '';

    public string $abName = '';

    public string $abCampaignId = '';

    public string $abHypothesis = '';

    public string $abVariantA = '';

    public string $abVariantB = '';

    public string $abStatus = 'draft';

    public string $ruleKey = 'mcp_failed_calls';

    public string $ruleWarningThreshold = '5';

    public string $ruleCriticalThreshold = '15';

    public bool $ruleEnabled = true;

    public array $abTests = [];

    public array $alertRules = [];

    public array $alertEvents = [];

    public function mount(CartosApiClient $api): void
    {
        $this->seedAlertRules();
        $this->refreshData($api);
    }

    public function refreshData(CartosApiClient $api): void
    {
        $campaignsResponse = $api->campaigns();
        $workflowsResponse = $api->workflows();
        $transactionsResponse = $api->transactions();
        $usageResponse = $api->usageSummary();
        $mcpResponse = $api->mcpAnalytics();
        $healthResponse = $api->healthOverview();

        $campaignItems = $campaignsResponse['ok'] ? ($campaignsResponse['data']['items'] ?? []) : [];
        $workflowNodes = $workflowsResponse['ok'] ? ($workflowsResponse['data']['nodes'] ?? []) : [];
        $workflowEdges = $workflowsResponse['ok'] ? ($workflowsResponse['data']['edges'] ?? []) : [];
        $transactionItems = $transactionsResponse['ok'] ? ($transactionsResponse['data']['transactions'] ?? []) : [];
        $usageItems = $usageResponse['ok'] ? ($usageResponse['data']['events'] ?? []) : [];
        $usageSummary = $usageResponse['ok'] ? ($usageResponse['data']['summary'] ?? []) : [];
        $mcpData = $mcpResponse['ok'] ? $mcpResponse['data'] : [];

        $this->campaigns = array_slice($campaignItems, 0, 50);
        $this->transactions = array_slice($transactionItems, 0, 50);
        $this->usageEvents = array_slice($usageItems, 0, 50);
        $this->health = $healthResponse;

        $generated = count(array_filter($campaignItems, fn (array $item) => ($item['status'] ?? '') === 'generated'));
        $fallback = count(array_filter($campaignItems, fn (array $item) => ($item['status'] ?? '') === 'fallback'));
        $failed = count(array_filter($campaignItems, fn (array $item) => ($item['status'] ?? '') === 'failed'));

        $this->campaignSummary = [
            'total' => count($campaignItems),
            'generated' => $generated,
            'fallback' => $fallback,
            'failed' => $failed,
        ];

        $this->workflowSummary = [
            'nodes' => count($workflowNodes),
            'edges' => count($workflowEdges),
        ];

        $succeededAmount = 0;
        $refundedAmount = 0;
        foreach ($transactionItems as $transaction) {
            $amount = (int) ($transaction['amount'] ?? 0);
            $status = (string) ($transaction['status'] ?? 'pending');
            if ($status === 'succeeded') {
                $succeededAmount += $amount;
            }
            if ($status === 'refunded' || $status === 'partially_refunded') {
                $refundedAmount += (int) ($transaction['refundedAmount'] ?? 0);
            }
        }

        $this->revenueSummary = [
            'transactions' => count($transactionItems),
            'gross' => $succeededAmount,
            'refunded' => $refundedAmount,
            'pendingUsage' => (int) ($usageSummary['pendingEvents'] ?? 0),
        ];

        $withRefinements = count(array_filter($campaignItems, function (array $campaign): bool {
            return count($campaign['versions'] ?? []) > 1;
        }));

        $this->aiSummary = [
            'campaigns' => count($campaignItems),
            'refined' => $withRefinements,
            'failed' => $failed,
        ];

        $byOperation = $mcpData['byOperation'] ?? [];
        $this->mcpSummary = [
            'total' => (int) ($mcpData['total'] ?? 0),
            'failed' => (int) ($mcpData['failed'] ?? 0),
            'operations' => is_array($byOperation) ? count($byOperation) : 0,
        ];

        $campaignRevenue = [];
        foreach ($transactionItems as $transaction) {
            $campaignId = (string) ($transaction['campaignId'] ?? 'unattributed');
            if ($campaignId === '') {
                $campaignId = 'unattributed';
            }
            $campaignRevenue[$campaignId] = ($campaignRevenue[$campaignId] ?? 0) + (int) ($transaction['amount'] ?? 0);
        }
        arsort($campaignRevenue);

        $this->roiSummary = [
            'campaignsWithRevenue' => count($campaignRevenue),
            'topCampaigns' => array_slice($campaignRevenue, 0, 5, true),
        ];

        $this->abTests = AbTest::query()->latest()->limit(20)->get()->toArray();
        $this->alertRules = AlertRule::query()->orderBy('rule_key')->get()->toArray();
        $this->alertEvents = $this->evaluateAlerts($failed, (int) ($mcpData['failed'] ?? 0), (int) ($usageSummary['pendingEvents'] ?? 0));
    }

    public function triggerWorkflow(CartosApiClient $api): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot trigger workflows.');

            return;
        }

        $event = [
            'type' => $this->triggerType,
            'source' => 'admin-panel',
            'data' => $this->triggerType === 'product.created'
                ? [
                    'id' => $this->triggerProductId,
                    'title' => $this->triggerProductTitle,
                    'variants' => [],
                ]
                : [
                    'id' => $this->triggerVariantId,
                    'productId' => $this->triggerVariantProductId,
                    'sku' => $this->triggerVariantSku,
                ],
        ];

        $response = $api->triggerWorkflow($event);
        if (! $response['ok']) {
            $this->notifyError($response['error'] ?? 'Failed to trigger workflow.');

            return;
        }

        $this->notifySuccess('Workflow event accepted.');
        $this->refreshData($api);
    }

    public function loadWorkflowHistory(CartosApiClient $api): void
    {
        if ($this->historyExecutionId === '') {
            $this->notifyError('Execution ID is required.');

            return;
        }

        $response = $api->workflowHistory($this->historyExecutionId);
        if (! $response['ok']) {
            $this->notifyError($response['error'] ?? 'Failed to fetch workflow history.');
            $this->workflowHistoryItems = [];

            return;
        }

        $this->workflowHistoryItems = $response['data']['items'] ?? [];
        $this->notifySuccess('Workflow history loaded.');
    }

    public function createRefund(CartosApiClient $api): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot create refunds.');

            return;
        }

        if ($this->refundTransactionId === '') {
            $this->notifyError('Transaction ID is required.');

            return;
        }

        $payload = ['transactionId' => $this->refundTransactionId];
        if (is_numeric($this->refundAmount) && (int) $this->refundAmount > 0) {
            $payload['amount'] = (int) $this->refundAmount;
        }

        $response = $api->createRefund($payload);
        if (! $response['ok']) {
            $this->notifyError($response['error'] ?? 'Failed to create refund.');

            return;
        }

        $this->notifySuccess('Refund request submitted to payments service.');
        $this->refreshData($api);
    }

    public function createAbTest(): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot manage A/B tests.');

            return;
        }

        if ($this->abName === '' || $this->abVariantA === '' || $this->abVariantB === '') {
            $this->notifyError('Name and both variant payloads are required.');

            return;
        }

        AbTest::query()->create([
            'name' => $this->abName,
            'campaign_id' => $this->abCampaignId ?: null,
            'hypothesis' => $this->abHypothesis ?: null,
            'variant_a' => $this->abVariantA,
            'variant_b' => $this->abVariantB,
            'status' => $this->abStatus,
            'started_at' => $this->abStatus === 'running' ? now() : null,
        ]);

        $this->abName = '';
        $this->abCampaignId = '';
        $this->abHypothesis = '';
        $this->abVariantA = '';
        $this->abVariantB = '';
        $this->abStatus = 'draft';

        $this->abTests = AbTest::query()->latest()->limit(20)->get()->toArray();
        $this->notifySuccess('A/B test created.');
    }

    public function upsertAlertRule(): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot modify alert rules.');

            return;
        }

        AlertRule::query()->updateOrCreate(
            ['rule_key' => $this->ruleKey],
            [
                'label' => ucwords(str_replace('_', ' ', $this->ruleKey)),
                'warning_threshold' => (float) $this->ruleWarningThreshold,
                'critical_threshold' => (float) $this->ruleCriticalThreshold,
                'enabled' => $this->ruleEnabled,
            ],
        );

        $this->alertRules = AlertRule::query()->orderBy('rule_key')->get()->toArray();
        $this->notifySuccess('Alert rule saved.');
    }

    public function dispatchAlertDigest(): void
    {
        $critical = array_values(array_filter($this->alertEvents, fn (array $event) => $event['level'] === 'critical'));
        if ($critical === []) {
            $this->notifySuccess('No critical alerts to dispatch.');

            return;
        }

        Log::warning('SCRUM-11 alert digest', ['alerts' => $critical]);
        $this->notifySuccess(sprintf('Alert digest dispatched with %d critical alerts.', count($critical)));
    }

    private function seedAlertRules(): void
    {
        $defaults = [
            ['rule_key' => 'campaign_failed_count', 'label' => 'Failed Campaigns', 'warning_threshold' => 1, 'critical_threshold' => 3],
            ['rule_key' => 'mcp_failed_calls', 'label' => 'MCP Failed Calls', 'warning_threshold' => 5, 'critical_threshold' => 15],
            ['rule_key' => 'payments_pending_usage', 'label' => 'Pending Usage Events', 'warning_threshold' => 10, 'critical_threshold' => 25],
        ];

        foreach ($defaults as $rule) {
            AlertRule::query()->firstOrCreate(
                ['rule_key' => $rule['rule_key']],
                $rule + ['enabled' => true],
            );
        }
    }

    private function evaluateAlerts(int $failedCampaigns, int $failedMcpCalls, int $pendingUsage): array
    {
        $values = [
            'campaign_failed_count' => $failedCampaigns,
            'mcp_failed_calls' => $failedMcpCalls,
            'payments_pending_usage' => $pendingUsage,
        ];

        $alerts = [];
        foreach (AlertRule::query()->where('enabled', true)->get() as $rule) {
            $value = (float) ($values[$rule->rule_key] ?? 0);
            $level = 'ok';
            if ($value >= $rule->critical_threshold) {
                $level = 'critical';
            } elseif ($value >= $rule->warning_threshold) {
                $level = 'warning';
            }

            $alerts[] = [
                'rule' => $rule->label,
                'key' => $rule->rule_key,
                'value' => $value,
                'warning' => $rule->warning_threshold,
                'critical' => $rule->critical_threshold,
                'level' => $level,
            ];
        }

        return $alerts;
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
