<x-filament-panels::page>
    <div class="space-y-6">
        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <div class="mb-3 flex items-center justify-between">
                <h2 class="text-lg font-semibold">Filters</h2>
                <div class="flex gap-2">
                    <x-filament::button color="gray" wire:click="applyFilters">Apply</x-filament::button>
                    <x-filament::button color="gray" wire:click="refreshStatuses">Refresh statuses</x-filament::button>
                    <x-filament::button color="danger" wire:click="replayFailed">Replay failed</x-filament::button>
                </div>
            </div>

            <div class="grid gap-3 md:grid-cols-3">
                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Status</span>
                    <select wire:model="statusFilter" class="w-full rounded border px-2 py-1 dark:bg-gray-800">
                        <option value="">all</option>
                        <option value="queued">queued</option>
                        <option value="sending">sending</option>
                        <option value="sent">sent</option>
                        <option value="delivered">delivered</option>
                        <option value="failed">failed</option>
                        <option value="dead_letter">dead_letter</option>
                        <option value="failed_send">failed_send</option>
                        <option value="failed_replay">failed_replay</option>
                    </select>
                </label>

                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Channel</span>
                    <select wire:model="channelFilter" class="w-full rounded border px-2 py-1 dark:bg-gray-800">
                        <option value="">all</option>
                        <option value="email">email</option>
                        <option value="telegram">telegram</option>
                        <option value="discord">discord</option>
                        <option value="whatsapp">whatsapp</option>
                    </select>
                </label>

                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Search</span>
                    <input wire:model="search" type="text" placeholder="campaign, recipient, message id, error..." class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>
            </div>
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <div class="mb-3 flex items-center justify-between">
                <h2 class="text-lg font-semibold">Delivery records</h2>
            </div>
            <div class="overflow-x-auto">
                <table class="min-w-full text-sm">
                    <thead class="text-left text-xs uppercase text-gray-500">
                        <tr>
                            <th class="px-2 py-2">When</th>
                            <th class="px-2 py-2">Campaign</th>
                            <th class="px-2 py-2">Channel</th>
                            <th class="px-2 py-2">Recipient</th>
                            <th class="px-2 py-2">Status</th>
                            <th class="px-2 py-2">Attempts</th>
                            <th class="px-2 py-2">Message ID</th>
                            <th class="px-2 py-2">Failure diagnostics</th>
                            <th class="px-2 py-2">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse ($rows as $row)
                            <tr class="border-t border-gray-100 dark:border-gray-700">
                                <td class="px-2 py-2 text-xs text-gray-500">{{ $row['created_at'] ?? '' }}</td>
                                <td class="px-2 py-2 text-xs">{{ $row['campaign_id'] ?? '' }}</td>
                                <td class="px-2 py-2">{{ $row['channel'] ?? '' }}</td>
                                <td class="px-2 py-2 text-xs">{{ $row['recipient'] ?? '' }}</td>
                                <td class="px-2 py-2">
                                    <span class="rounded bg-gray-100 px-2 py-1 text-xs dark:bg-gray-700">
                                        {{ $row['status'] ?? '' }}
                                    </span>
                                </td>
                                <td class="px-2 py-2 text-xs">{{ $row['attempts'] ?? 0 }}</td>
                                <td class="px-2 py-2 text-xs">{{ $row['message_id'] ?? '' }}</td>
                                <td class="px-2 py-2 text-xs text-red-500">{{ $row['last_error'] ?? '' }}</td>
                                <td class="px-2 py-2">
                                    <x-filament::button size="xs" color="gray" wire:click="replayDispatch({{ $row['id'] }})">
                                        Replay
                                    </x-filament::button>
                                </td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="9" class="px-2 py-4 text-center text-sm text-gray-500">
                                    No delivery records match current filters.
                                </td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <div class="mb-3 flex items-center justify-between">
                <h2 class="text-lg font-semibold">Diagnostics</h2>
                <x-filament::button color="gray" wire:click="refreshDiagnostics">Refresh diagnostics</x-filament::button>
            </div>

            <div class="grid gap-4 lg:grid-cols-2">
                <div class="rounded-lg border p-3 text-sm dark:border-gray-700">
                    <p class="mb-2 font-medium">Messaging channel readiness</p>
                    <pre class="overflow-auto text-xs">{{ json_encode($diagnostics['channels']['data']['channels'] ?? [], JSON_PRETTY_PRINT) }}</pre>
                </div>
                <div class="rounded-lg border p-3 text-sm dark:border-gray-700">
                    <p class="mb-2 font-medium">Service health snapshot</p>
                    <pre class="overflow-auto text-xs">{{ json_encode($diagnostics['health'] ?? [], JSON_PRETTY_PRINT) }}</pre>
                </div>
            </div>
        </section>
    </div>
</x-filament-panels::page>
