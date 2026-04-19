<x-filament-panels::page>
    <div class="space-y-8">
        <section class="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            <div class="rounded-xl border bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <p class="text-xs text-gray-500">Campaigns</p>
                <p class="text-2xl font-semibold">{{ $campaignSummary['total'] ?? 0 }}</p>
                <p class="text-xs text-gray-500">generated {{ $campaignSummary['generated'] ?? 0 }} | failed {{ $campaignSummary['failed'] ?? 0 }}</p>
            </div>
            <div class="rounded-xl border bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <p class="text-xs text-gray-500">Workflows</p>
                <p class="text-2xl font-semibold">{{ $workflowSummary['nodes'] ?? 0 }}</p>
                <p class="text-xs text-gray-500">edges {{ $workflowSummary['edges'] ?? 0 }}</p>
            </div>
            <div class="rounded-xl border bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <p class="text-xs text-gray-500">Revenue (minor units)</p>
                <p class="text-2xl font-semibold">{{ $revenueSummary['gross'] ?? 0 }}</p>
                <p class="text-xs text-gray-500">refunded {{ $revenueSummary['refunded'] ?? 0 }}</p>
            </div>
            <div class="rounded-xl border bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <p class="text-xs text-gray-500">AI refined</p>
                <p class="text-2xl font-semibold">{{ $aiSummary['refined'] ?? 0 }}</p>
                <p class="text-xs text-gray-500">failed {{ $aiSummary['failed'] ?? 0 }}</p>
            </div>
            <div class="rounded-xl border bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <p class="text-xs text-gray-500">MCP failures</p>
                <p class="text-2xl font-semibold">{{ $mcpSummary['failed'] ?? 0 }}</p>
                <p class="text-xs text-gray-500">total ops {{ $mcpSummary['total'] ?? 0 }}</p>
            </div>
            <div class="rounded-xl border bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <p class="text-xs text-gray-500">Campaign ROI groups</p>
                <p class="text-2xl font-semibold">{{ $roiSummary['campaignsWithRevenue'] ?? 0 }}</p>
                <p class="text-xs text-gray-500">top 5 ranked</p>
            </div>
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <div class="mb-3 flex items-center justify-between">
                <h2 class="text-lg font-semibold">SCRUM-76 foundation + service health</h2>
                <x-filament::button wire:click="refreshData">Refresh</x-filament::button>
            </div>
            <div class="overflow-x-auto">
                <table class="min-w-full text-sm">
                    <thead class="text-left text-xs uppercase text-gray-500">
                        <tr>
                            <th class="px-2 py-2">Service</th>
                            <th class="px-2 py-2">Status</th>
                            <th class="px-2 py-2">Details</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($health as $service => $status)
                            <tr class="border-t border-gray-100 dark:border-gray-700">
                                <td class="px-2 py-2 font-medium">{{ $service }}</td>
                                <td class="px-2 py-2">{{ ($status['ok'] ?? false) ? 'ok' : 'error' }}</td>
                                <td class="px-2 py-2 text-xs text-gray-500">{{ ($status['error'] ?? '') ?: json_encode($status['data'] ?? []) }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">SCRUM-78 workflow monitoring + controls</h2>
            <div class="grid gap-4 lg:grid-cols-2">
                <form wire:submit="triggerWorkflow" class="space-y-2 rounded-lg border p-3 dark:border-gray-700">
                    <p class="text-sm font-medium">Trigger workflow event</p>
                    <select wire:model="triggerType" class="w-full rounded border px-2 py-1 dark:bg-gray-800">
                        <option value="product.created">product.created</option>
                        <option value="variant.created">variant.created</option>
                    </select>
                    <input wire:model="triggerProductId" type="text" placeholder="product id" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <input wire:model="triggerProductTitle" type="text" placeholder="product title" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <input wire:model="triggerVariantId" type="text" placeholder="variant id" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <input wire:model="triggerVariantProductId" type="text" placeholder="variant product id" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <input wire:model="triggerVariantSku" type="text" placeholder="variant sku" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <x-filament::button type="submit">Trigger</x-filament::button>
                </form>

                <form wire:submit="loadWorkflowHistory" class="space-y-2 rounded-lg border p-3 dark:border-gray-700">
                    <p class="text-sm font-medium">Inspect workflow execution history</p>
                    <input wire:model="historyExecutionId" type="text" placeholder="execution id" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <x-filament::button type="submit" color="gray">Load history</x-filament::button>
                    <div class="max-h-56 overflow-auto rounded border p-2 text-xs dark:border-gray-700">
                        @forelse ($workflowHistoryItems as $item)
                            <div class="mb-1 border-b pb-1 dark:border-gray-700">
                                <strong>{{ $item['status'] ?? 'step' }}</strong> - {{ $item['detail'] ?? '' }}
                            </div>
                        @empty
                            <p class="text-gray-500">No history loaded.</p>
                        @endforelse
                    </div>
                </form>
            </div>
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">SCRUM-77/80 campaign analytics + AI logs</h2>
            <div class="overflow-x-auto">
                <table class="min-w-full text-sm">
                    <thead class="text-left text-xs uppercase text-gray-500">
                        <tr>
                            <th class="px-2 py-2">Campaign</th>
                            <th class="px-2 py-2">Status</th>
                            <th class="px-2 py-2">Intent</th>
                            <th class="px-2 py-2">Summary</th>
                            <th class="px-2 py-2">Versions</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($campaigns as $campaign)
                            <tr class="border-t border-gray-100 dark:border-gray-700">
                                <td class="px-2 py-2">{{ $campaign['campaignId'] ?? '' }}</td>
                                <td class="px-2 py-2">{{ $campaign['status'] ?? '' }}</td>
                                <td class="px-2 py-2">{{ $campaign['activeVersion']['strategy']['intent'] ?? '' }}</td>
                                <td class="px-2 py-2 text-xs">{{ $campaign['activeVersion']['strategy']['summary'] ?? '' }}</td>
                                <td class="px-2 py-2">{{ count($campaign['versions'] ?? []) }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>

        <section class="grid gap-4 lg:grid-cols-2">
            <div class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <h2 class="mb-3 text-lg font-semibold">SCRUM-79/83 revenue + billing UI</h2>
                <form wire:submit="createRefund" class="mb-3 grid gap-2">
                    <input wire:model="refundTransactionId" type="text" placeholder="transaction id for refund" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <input wire:model="refundAmount" type="number" placeholder="amount (optional, minor units)" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <x-filament::button type="submit">Create refund</x-filament::button>
                </form>
                <div class="max-h-72 overflow-auto">
                    <table class="min-w-full text-xs">
                        <thead class="text-left text-[11px] uppercase text-gray-500">
                            <tr>
                                <th class="px-2 py-1">Transaction</th>
                                <th class="px-2 py-1">Campaign</th>
                                <th class="px-2 py-1">Amount</th>
                                <th class="px-2 py-1">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            @foreach ($transactions as $transaction)
                                <tr class="border-t border-gray-100 dark:border-gray-700">
                                    <td class="px-2 py-1">{{ $transaction['transactionId'] ?? '' }}</td>
                                    <td class="px-2 py-1">{{ $transaction['campaignId'] ?? 'n/a' }}</td>
                                    <td class="px-2 py-1">{{ $transaction['amount'] ?? 0 }} {{ strtoupper($transaction['currency'] ?? 'usd') }}</td>
                                    <td class="px-2 py-1">{{ $transaction['status'] ?? '' }}</td>
                                </tr>
                            @endforeach
                        </tbody>
                    </table>
                </div>
            </div>

            <div class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <h2 class="mb-3 text-lg font-semibold">SCRUM-81/82 AI + MCP usage diagnostics</h2>
                <p class="text-sm text-gray-500">MCP failed calls: {{ $mcpSummary['failed'] ?? 0 }}</p>
                <p class="text-sm text-gray-500">Pending usage events: {{ $revenueSummary['pendingUsage'] ?? 0 }}</p>
                <div class="mt-3 max-h-72 overflow-auto">
                    <table class="min-w-full text-xs">
                        <thead class="text-left text-[11px] uppercase text-gray-500">
                            <tr>
                                <th class="px-2 py-1">Metric</th>
                                <th class="px-2 py-1">Units</th>
                                <th class="px-2 py-1">Billable</th>
                                <th class="px-2 py-1">Synced</th>
                            </tr>
                        </thead>
                        <tbody>
                            @foreach ($usageEvents as $event)
                                <tr class="border-t border-gray-100 dark:border-gray-700">
                                    <td class="px-2 py-1">{{ $event['metric'] ?? '' }}</td>
                                    <td class="px-2 py-1">{{ $event['units'] ?? 0 }}</td>
                                    <td class="px-2 py-1">{{ $event['billableUnits'] ?? 0 }}</td>
                                    <td class="px-2 py-1">{{ isset($event['syncedAt']) ? 'yes' : 'no' }}</td>
                                </tr>
                            @endforeach
                        </tbody>
                    </table>
                </div>
            </div>
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">SCRUM-84 campaign ROI and conversion rollup</h2>
            <div class="overflow-x-auto">
                <table class="min-w-full text-sm">
                    <thead class="text-left text-xs uppercase text-gray-500">
                        <tr>
                            <th class="px-2 py-2">Campaign</th>
                            <th class="px-2 py-2">Revenue (minor units)</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach (($roiSummary['topCampaigns'] ?? []) as $campaignId => $revenue)
                            <tr class="border-t border-gray-100 dark:border-gray-700">
                                <td class="px-2 py-2">{{ $campaignId }}</td>
                                <td class="px-2 py-2">{{ $revenue }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>

        <section class="grid gap-4 lg:grid-cols-2">
            <div class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <h2 class="mb-3 text-lg font-semibold">SCRUM-85 A/B testing registry</h2>
                <form wire:submit="createAbTest" class="grid gap-2">
                    <input wire:model="abName" type="text" placeholder="Test name" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <input wire:model="abCampaignId" type="text" placeholder="Campaign ID (optional)" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <textarea wire:model="abHypothesis" placeholder="Hypothesis" class="w-full rounded border px-2 py-1 dark:bg-gray-800"></textarea>
                    <textarea wire:model="abVariantA" placeholder="Variant A payload" class="w-full rounded border px-2 py-1 dark:bg-gray-800"></textarea>
                    <textarea wire:model="abVariantB" placeholder="Variant B payload" class="w-full rounded border px-2 py-1 dark:bg-gray-800"></textarea>
                    <select wire:model="abStatus" class="w-full rounded border px-2 py-1 dark:bg-gray-800">
                        <option value="draft">draft</option>
                        <option value="running">running</option>
                        <option value="completed">completed</option>
                    </select>
                    <x-filament::button type="submit">Create A/B test</x-filament::button>
                </form>
                <div class="mt-3 max-h-56 overflow-auto rounded border p-2 text-xs dark:border-gray-700">
                    @foreach ($abTests as $test)
                        <div class="mb-2 border-b pb-1 dark:border-gray-700">
                            <p class="font-medium">{{ $test['name'] }} ({{ $test['status'] }})</p>
                            <p class="text-gray-500">{{ $test['campaign_id'] ?: 'no campaign linked' }}</p>
                        </div>
                    @endforeach
                </div>
            </div>

            <div class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <h2 class="mb-3 text-lg font-semibold">SCRUM-86 alerting and anomaly controls</h2>
                <form wire:submit="upsertAlertRule" class="grid gap-2">
                    <select wire:model="ruleKey" class="w-full rounded border px-2 py-1 dark:bg-gray-800">
                        <option value="campaign_failed_count">campaign_failed_count</option>
                        <option value="mcp_failed_calls">mcp_failed_calls</option>
                        <option value="payments_pending_usage">payments_pending_usage</option>
                    </select>
                    <input wire:model="ruleWarningThreshold" type="number" step="0.01" placeholder="warning threshold" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <input wire:model="ruleCriticalThreshold" type="number" step="0.01" placeholder="critical threshold" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    <label class="text-sm">
                        <input wire:model="ruleEnabled" type="checkbox" />
                        Enabled
                    </label>
                    <x-filament::button type="submit">Save rule</x-filament::button>
                </form>
                <x-filament::button wire:click="dispatchAlertDigest" color="danger" class="mt-2">Dispatch critical alert digest</x-filament::button>
                <div class="mt-3 max-h-56 overflow-auto rounded border p-2 text-xs dark:border-gray-700">
                    @foreach ($alertEvents as $alert)
                        <div class="mb-2 border-b pb-1 dark:border-gray-700">
                            <p class="font-medium">{{ $alert['rule'] }} - <span class="uppercase">{{ $alert['level'] }}</span></p>
                            <p class="text-gray-500">value {{ $alert['value'] }} | warn {{ $alert['warning'] }} | critical {{ $alert['critical'] }}</p>
                        </div>
                    @endforeach
                </div>
            </div>
        </section>
    </div>
</x-filament-panels::page>
