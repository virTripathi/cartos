<?php

namespace App\Filament\Pages;

use App\Enums\AdminRole;
use App\Models\DemoChannelDispatch;
use App\Support\CartosApiClient;
use BackedEnum;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Illuminate\Support\Facades\Auth;
use UnitEnum;

class DeliveryCenter extends Page
{
    protected static string | BackedEnum | null $navigationIcon = 'heroicon-o-inbox-stack';

    protected static ?string $navigationLabel = 'Delivery Center';

    protected static string | UnitEnum | null $navigationGroup = 'Mercury Control Plane';

    protected static ?int $navigationSort = 3;

    protected string $view = 'filament.pages.delivery-center';

    public string $statusFilter = '';

    public string $channelFilter = '';

    public string $search = '';

    public array $rows = [];

    public array $diagnostics = [];

    public function mount(CartosApiClient $api): void
    {
        $this->loadRows();
        $this->loadDiagnostics($api);
    }

    public function applyFilters(): void
    {
        $this->loadRows();
    }

    public function refreshDiagnostics(CartosApiClient $api): void
    {
        $this->loadDiagnostics($api);
        $this->notifySuccess('Diagnostics refreshed.');
    }

    public function refreshStatuses(CartosApiClient $api): void
    {
        $query = $this->filteredQuery()->limit(100);
        $records = $query->get();
        foreach ($records as $record) {
            if (! $record->message_id) {
                continue;
            }

            $status = $api->messageStatus($record->message_id);
            if (! $status['ok']) {
                $record->update([
                    'last_error' => $status['error'] ?? 'Failed to fetch message status.',
                ]);
                continue;
            }

            $message = $status['data']['message'] ?? null;
            if (! is_array($message)) {
                continue;
            }

            $record->update([
                'status' => (string) ($message['status'] ?? $record->status),
                'attempts' => (int) ($message['attempts'] ?? $record->attempts),
                'provider_message_id' => (string) ($message['providerMessageId'] ?? $record->provider_message_id),
                'last_error' => isset($message['lastError']) ? (string) $message['lastError'] : $record->last_error,
                'response' => $message,
            ]);
        }

        $this->loadRows();
        $this->notifySuccess('Delivery statuses refreshed.');
    }

    public function replayDispatch(int $dispatchId, CartosApiClient $api): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot replay deliveries.');

            return;
        }

        $record = DemoChannelDispatch::query()->find($dispatchId);
        if (! $record) {
            $this->notifyError('Dispatch record not found.');

            return;
        }
        if (! $record->message_id) {
            $this->notifyError('Cannot replay because message ID is missing.');

            return;
        }

        $replay = $api->replayMessage($record->message_id);
        if (! $replay['ok']) {
            $record->update([
                'status' => 'failed_replay',
                'last_error' => $replay['error'] ?? 'Replay request failed.',
                'response' => $replay['data'] ?? [],
            ]);
            $this->loadRows();
            $this->notifyError($record->last_error ?? 'Replay request failed.');

            return;
        }

        $message = $replay['data']['message'] ?? [];
        $record->update([
            'status' => (string) ($message['status'] ?? 'queued'),
            'attempts' => (int) ($message['attempts'] ?? $record->attempts),
            'last_error' => isset($message['lastError']) ? (string) $message['lastError'] : null,
            'provider_message_id' => (string) ($message['providerMessageId'] ?? $record->provider_message_id),
            'response' => $message,
        ]);

        $this->loadRows();
        $this->notifySuccess(sprintf('Replay queued for %s.', $record->channel));
    }

    public function replayFailed(CartosApiClient $api): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot replay deliveries.');

            return;
        }

        $records = $this->filteredQuery()
            ->whereIn('status', ['failed', 'dead_letter', 'failed_send', 'failed_replay'])
            ->whereNotNull('message_id')
            ->limit(25)
            ->get();

        $queued = 0;
        foreach ($records as $record) {
            $replay = $api->replayMessage((string) $record->message_id);
            if (! $replay['ok']) {
                $record->update([
                    'status' => 'failed_replay',
                    'last_error' => $replay['error'] ?? 'Replay failed.',
                    'response' => $replay['data'] ?? [],
                ]);
                continue;
            }

            $message = $replay['data']['message'] ?? [];
            $record->update([
                'status' => (string) ($message['status'] ?? 'queued'),
                'attempts' => (int) ($message['attempts'] ?? $record->attempts),
                'last_error' => isset($message['lastError']) ? (string) $message['lastError'] : null,
                'provider_message_id' => (string) ($message['providerMessageId'] ?? $record->provider_message_id),
                'response' => $message,
            ]);
            $queued++;
        }

        $this->loadRows();
        $this->notifySuccess(sprintf('Replay requested for %d failed messages.', $queued));
    }

    private function loadRows(): void
    {
        $this->rows = $this->filteredQuery()
            ->latest('id')
            ->limit(100)
            ->get()
            ->toArray();
    }

    private function filteredQuery()
    {
        $query = DemoChannelDispatch::query();
        if ($this->statusFilter !== '') {
            $query->where('status', $this->statusFilter);
        }
        if ($this->channelFilter !== '') {
            $query->where('channel', $this->channelFilter);
        }
        if ($this->search !== '') {
            $search = trim($this->search);
            $query->where(function ($nested) use ($search): void {
                $nested
                    ->where('campaign_id', 'like', '%'.$search.'%')
                    ->orWhere('recipient', 'like', '%'.$search.'%')
                    ->orWhere('message_id', 'like', '%'.$search.'%')
                    ->orWhere('last_error', 'like', '%'.$search.'%');
            });
        }

        return $query;
    }

    private function loadDiagnostics(CartosApiClient $api): void
    {
        $channels = $api->messagingChannelsConfig();
        $health = $api->healthOverview();
        $this->diagnostics = [
            'channels' => $channels,
            'health' => $health,
        ];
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
