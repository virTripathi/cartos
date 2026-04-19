<x-filament-panels::page>
    <div class="space-y-6">
        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">OAuth bearer setup</h2>
            <div class="grid gap-3 md:grid-cols-2">
                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Email</span>
                    <input wire:model="oauthEmail" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>
                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Password</span>
                    <input wire:model="oauthPassword" type="password" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>
                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Client ID</span>
                    <input wire:model="oauthClientId" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>
                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Client Secret</span>
                    <input wire:model="oauthClientSecret" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>
                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Audience</span>
                    <input wire:model="oauthAudience" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>
                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">Requested scope</span>
                    <input wire:model="oauthScope" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>
                <label class="text-sm md:col-span-2">
                    <span class="mb-1 block text-xs text-gray-500">Bearer token</span>
                    <textarea wire:model="oauthBearerToken" rows="3" class="w-full rounded border px-2 py-1 font-mono text-xs dark:bg-gray-800"></textarea>
                </label>
            </div>
            <div class="mt-3 flex gap-2">
                <x-filament::button wire:click="mintOauthToken">Mint OAuth token</x-filament::button>
                <x-filament::button wire:click="introspectOauthToken" color="gray">Introspect token</x-filament::button>
                <x-filament::button wire:click="runOAuthChecks" color="gray">Run OAuth MCP checks</x-filament::button>
            </div>
            @if ($oauthIntrospection !== [])
                <div class="mt-3 rounded-lg border p-3 dark:border-gray-700">
                    <p class="mb-2 text-sm font-medium">Token introspection</p>
                    <pre class="overflow-auto text-xs">{{ json_encode($oauthIntrospection, JSON_PRETTY_PRINT) }}</pre>
                </div>
            @endif
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">API key mode</h2>
            <div class="grid gap-3 md:grid-cols-2">
                <label class="text-sm md:col-span-2">
                    <span class="mb-1 block text-xs text-gray-500">MCP API key</span>
                    <input wire:model="apiKey" type="text" class="w-full rounded border px-2 py-1 font-mono text-xs dark:bg-gray-800" />
                </label>
                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">New API key name</span>
                    <input wire:model="newApiKeyName" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>
                <label class="text-sm">
                    <span class="mb-1 block text-xs text-gray-500">New API key scopes</span>
                    <input wire:model="newApiKeyScopes" type="text" class="w-full rounded border px-2 py-1 dark:bg-gray-800" />
                </label>
            </div>
            <div class="mt-3 flex gap-2">
                <x-filament::button wire:click="runApiKeyChecks" color="gray">Run API key MCP checks</x-filament::button>
                <x-filament::button wire:click="createScopedApiKey">Create scoped API key (admin scope)</x-filament::button>
            </div>
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">Latest MCP checks</h2>
            <div class="overflow-x-auto">
                <table class="min-w-full text-sm">
                    <thead class="text-left text-xs uppercase text-gray-500">
                        <tr>
                            <th class="px-2 py-2">Mode</th>
                            <th class="px-2 py-2">Operation</th>
                            <th class="px-2 py-2">Required scope</th>
                            <th class="px-2 py-2">Status</th>
                            <th class="px-2 py-2">HTTP</th>
                            <th class="px-2 py-2">Error</th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse ($lastChecks as $check)
                            <tr class="border-t border-gray-100 dark:border-gray-700">
                                <td class="px-2 py-2">{{ $check['mode'] ?? '' }}</td>
                                <td class="px-2 py-2">{{ $check['operation'] ?? '' }}</td>
                                <td class="px-2 py-2 text-xs">{{ $check['requiredScope'] ?? 'none' }}</td>
                                <td class="px-2 py-2">{{ ($check['ok'] ?? false) ? 'ok' : 'failed' }}</td>
                                <td class="px-2 py-2 text-xs">{{ $check['status'] ?? 0 }}</td>
                                <td class="px-2 py-2 text-xs text-red-500">{{ $check['error'] ?? '' }}</td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="6" class="px-2 py-4 text-center text-sm text-gray-500">
                                    No checks executed yet.
                                </td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">Audit trail</h2>
            <div class="overflow-x-auto">
                <table class="min-w-full text-sm">
                    <thead class="text-left text-xs uppercase text-gray-500">
                        <tr>
                            <th class="px-2 py-2">When</th>
                            <th class="px-2 py-2">Mode</th>
                            <th class="px-2 py-2">Operation</th>
                            <th class="px-2 py-2">Scope</th>
                            <th class="px-2 py-2">Result</th>
                            <th class="px-2 py-2">HTTP</th>
                            <th class="px-2 py-2">Message</th>
                        </tr>
                    </thead>
                    <tbody>
                        @forelse ($auditRows as $row)
                            <tr class="border-t border-gray-100 dark:border-gray-700">
                                <td class="px-2 py-2 text-xs text-gray-500">{{ $row['created_at'] ?? '' }}</td>
                                <td class="px-2 py-2">{{ $row['mode'] ?? '' }}</td>
                                <td class="px-2 py-2">{{ $row['operation'] ?? '' }}</td>
                                <td class="px-2 py-2 text-xs">{{ $row['required_scope'] ?? 'none' }}</td>
                                <td class="px-2 py-2">{{ ($row['ok'] ?? false) ? 'ok' : 'failed' }}</td>
                                <td class="px-2 py-2 text-xs">{{ $row['http_status'] ?? 0 }}</td>
                                <td class="px-2 py-2 text-xs text-red-500">{{ $row['message'] ?? '' }}</td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="7" class="px-2 py-4 text-center text-sm text-gray-500">
                                    No audit records yet.
                                </td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </section>

        <section class="rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h2 class="mb-3 text-lg font-semibold">General-purpose MCP client snippets</h2>
            <div class="grid gap-4 lg:grid-cols-2">
                <div class="rounded-lg border p-3 dark:border-gray-700">
                    <p class="mb-2 text-sm font-medium">Cursor MCP config (example)</p>
                    <pre class="overflow-auto text-xs">{
  "mcpServers": {
    "cartos": {
      "command": "node",
      "args": ["apps/mcp-server/dist/main.js"],
      "env": {
        "MCP_BOOTSTRAP_API_KEY": "&lt;your-api-key&gt;"
      }
    }
  }
}</pre>
                </div>
                <div class="rounded-lg border p-3 dark:border-gray-700">
                    <p class="mb-2 text-sm font-medium">HTTP auth checks</p>
                    <pre class="overflow-auto text-xs">GET /__cartos/discovery                (no auth)
GET /__cartos/resources/analytics       (api key or bearer, resources:*)
GET /__cartos/analytics                 (api key or bearer, resources:analytics:read)
POST /__cartos/keys                     (bearer/admin scope or api key admin scope)</pre>
                </div>
            </div>
        </section>
    </div>
</x-filament-panels::page>
