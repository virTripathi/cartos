<x-filament-panels::page>
    <div class="space-y-6">
        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">Create product and trigger event</h2>
            <form wire:submit="createProductAndTrigger" class="grid gap-3 md:grid-cols-2">
                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Product title</span>
                    <input wire:model="productTitle" type="text" required class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>

                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">SKU (optional)</span>
                    <input wire:model="sku" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>

                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Price (minor units, optional)</span>
                    <input wire:model="priceMinor" type="number" min="0" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>

                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Channel intent</span>
                    <select wire:model="channelIntent" class="w-full rounded border px-2 py-1 dark:bg-gray-800">
                        <option value="email">email</option>
                        <option value="telegram">telegram</option>
                        <option value="discord">discord</option>
                        <option value="whatsapp">whatsapp</option>
                    </select>
                </label>

                <div class="md:col-span-2">
                    <x-filament::button type="submit">Create Product and Trigger Campaign</x-filament::button>
                </div>
            </form>
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <div class="mb-3 flex items-center justify-between">
                <h2 class="text-lg font-semibold">Recent demo events</h2>
            </div>
            <div class="overflow-x-auto">
                <table class="min-w-full text-sm">
                    <thead class="text-left text-xs uppercase text-gray-500">
                        <tr>
                            <th class="px-2 py-2">When</th>
                            <th class="px-2 py-2">Product</th>
                            <th class="px-2 py-2">SKU</th>
                            <th class="px-2 py-2">Status</th>
                            <th class="px-2 py-2">Idempotency key</th>
                            <th class="px-2 py-2">Error</th>
                            <th class="px-2 py-2">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse ($recentEvents as $event)
                            <tr class="border-t border-gray-100 dark:border-gray-700">
                                <td class="px-2 py-2 text-xs text-gray-500">{{ $event['created_at'] ?? '' }}</td>
                                <td class="px-2 py-2">{{ $event['product_title'] ?? '' }}</td>
                                <td class="px-2 py-2">{{ $event['sku'] ?? 'n/a' }}</td>
                                <td class="px-2 py-2">
                                    <span class="rounded bg-gray-100 px-2 py-1 text-xs dark:bg-gray-700">
                                        {{ $event['status'] ?? 'unknown' }}
                                    </span>
                                </td>
                                <td class="px-2 py-2 text-xs">{{ $event['idempotency_key'] ?? '' }}</td>
                                <td class="px-2 py-2 text-xs text-red-500">{{ $event['error_message'] ?? '' }}</td>
                                <td class="px-2 py-2">
                                    <x-filament::button size="xs" color="gray" wire:click="retryEvent({{ $event['id'] }})">
                                        Retry
                                    </x-filament::button>
                                </td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="7" class="px-2 py-4 text-center text-sm text-gray-500">
                                    No demo events yet.
                                </td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </section>
    </div>
</x-filament-panels::page>
