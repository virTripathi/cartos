<x-filament-panels::page>
    <div class="space-y-6">
        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">Generate campaign copy</h2>
            <div class="grid gap-3 md:grid-cols-2">
                <label class="text-sm md:col-span-2">
                    <span class="mb-1 block text-xs text-gray-500">Source product event</span>
                    <select wire:model.live="selectedEventId" class="w-full rounded border px-2 py-1 dark:bg-gray-800">
                        <option value="">Select event...</option>
                        @foreach ($availableEvents as $event)
                            <option value="{{ $event['id'] }}">
                                #{{ $event['id'] }} - {{ $event['product_title'] }} ({{ $event['status'] }})
                            </option>
                        @endforeach
                    </select>
                </label>

                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Intent</span>
                    <select wire:model="intent" class="w-full rounded border px-2 py-1 dark:bg-gray-800">
                        <option value="launch">launch</option>
                        <option value="discount">discount</option>
                        <option value="feature_highlight">feature_highlight</option>
                        <option value="variant_update">variant_update</option>
                    </select>
                </label>

                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Segment</span>
                    <input wire:model="segment" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>
            </div>

            <div class="mt-4 grid gap-2 md:grid-cols-4">
                <label class="text-sm"><input wire:model="useEmail" type="checkbox" /> email</label>
                <label class="text-sm"><input wire:model="useTelegram" type="checkbox" /> telegram</label>
                <label class="text-sm"><input wire:model="useDiscord" type="checkbox" /> discord</label>
                <label class="text-sm"><input wire:model="useWhatsapp" type="checkbox" /> whatsapp</label>
            </div>

            <div class="mt-4">
                <x-filament::button wire:click="generateCampaign">Generate Campaign Copy</x-filament::button>
            </div>
        </section>

        @if ($generatedCampaign !== [])
            <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <div class="mb-3 flex items-center justify-between">
                    <h2 class="text-lg font-semibold">Generated campaign</h2>
                    <span class="rounded bg-gray-100 px-2 py-1 text-xs dark:bg-gray-700">
                        {{ $generatedCampaign['campaignId'] ?? 'campaign' }}
                    </span>
                </div>
                <p class="mb-3 text-sm text-gray-500">
                    {{ $generatedCampaign['activeVersion']['strategy']['summary'] ?? 'No summary available.' }}
                </p>
                <div class="grid gap-3 lg:grid-cols-2">
                    @foreach (($generatedCampaign['activeVersion']['messages'] ?? []) as $message)
                        <div class="rounded-lg border p-3 dark:border-gray-700">
                            <p class="text-xs uppercase text-gray-500">{{ $message['channel'] ?? 'channel' }}</p>
                            <p class="font-semibold">{{ $message['headline'] ?? '' }}</p>
                            <p class="mt-1 text-sm">{{ $message['body'] ?? '' }}</p>
                            <p class="mt-1 text-xs text-gray-500">CTA: {{ $message['cta'] ?? '' }}</p>
                        </div>
                    @endforeach
                </div>
            </section>

            <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <h2 class="mb-3 text-lg font-semibold">Publish settings</h2>
                <div class="grid gap-3 md:grid-cols-2">
                    <label class="text-sm">
                        <span class="mb-1 block text-xs text-gray-500">Email recipient</span>
                        <input wire:model="emailRecipient" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    </label>
                    <label class="text-sm">
                        <span class="mb-1 block text-xs text-gray-500">Telegram recipient</span>
                        <input wire:model="telegramRecipient" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    </label>
                    <label class="text-sm">
                        <span class="mb-1 block text-xs text-gray-500">Discord webhook/target</span>
                        <input wire:model="discordRecipient" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    </label>
                    <label class="text-sm">
                        <span class="mb-1 block text-xs text-gray-500">WhatsApp recipient</span>
                        <input wire:model="whatsappRecipient" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                    </label>
                </div>

                <div class="mt-4 flex gap-2">
                    <x-filament::button wire:click="publishCampaign">Publish to selected channels</x-filament::button>
                    <x-filament::button wire:click="refreshDeliveryStatuses" color="gray">Refresh delivery statuses</x-filament::button>
                </div>
            </section>
        @endif

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">Delivery timeline</h2>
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
                            <th class="px-2 py-2">Error</th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse ($dispatchRows as $row)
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
                                <td class="px-2 py-2 text-xs text-red-500">{{ $row['last_error'] ?? '' }}</td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="7" class="px-2 py-4 text-center text-sm text-gray-500">
                                    No dispatch activity yet.
                                </td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </section>
    </div>
</x-filament-panels::page>
