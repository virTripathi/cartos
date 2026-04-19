<?php

namespace App\Filament\Pages;

use App\Enums\AdminRole;
use App\Models\DemoChannelDispatch;
use App\Models\DemoProductEvent;
use App\Support\CartosApiClient;
use BackedEnum;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Illuminate\Support\Facades\Auth;
use UnitEnum;

class CampaignPipeline extends Page
{
    protected static string | BackedEnum | null $navigationIcon = 'heroicon-o-megaphone';

    protected static ?string $navigationLabel = 'Campaign Pipeline';

    protected static string | UnitEnum | null $navigationGroup = 'Mercury Control Plane';

    protected static ?int $navigationSort = 2;

    protected string $view = 'filament.pages.campaign-pipeline';

    public string $selectedEventId = '';

    public string $intent = 'launch';

    public string $segment = 'all customers';

    public bool $useEmail = true;

    public bool $useTelegram = false;

    public bool $useDiscord = false;

    public bool $useWhatsapp = false;

    public string $emailRecipient = 'qa@example.com';

    public string $telegramRecipient = '@cartos_demo';

    public string $discordRecipient = 'demo-discord-webhook';

    public string $whatsappRecipient = '+10000000000';

    public array $availableEvents = [];

    public array $generatedCampaign = [];

    public string $generatedCampaignId = '';

    public array $dispatchRows = [];

    public function mount(): void
    {
        $this->loadAvailableEvents();
        $this->loadDispatchRows();
    }

    public function generateCampaign(CartosApiClient $api): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot generate campaigns.');

            return;
        }

        $event = $this->selectedEvent();
        if (! $event) {
            $this->notifyError('Select a product event first.');

            return;
        }

        $channels = $this->selectedChannels();
        if ($channels === []) {
            $this->notifyError('Select at least one channel.');

            return;
        }

        $eventPayload = [
            'type' => 'product.created',
            'source' => 'admin-panel',
            'eventId' => $event['idempotency_key'] ?? ('pipeline-'.$event['id']),
            'data' => [
                'id' => $event['product_id'] ?: ('prod-'.$event['id']),
                'title' => $event['product_title'],
                'variants' => $event['sku']
                    ? [[
                        'id' => 'var-'.$event['id'],
                        'sku' => $event['sku'],
                        'title' => $event['product_title'],
                    ]]
                    : [],
            ],
        ];

        $response = $api->generateCampaign([
            'event' => $eventPayload,
            'intent' => $this->intent,
            'channels' => $channels,
            'segment' => trim($this->segment) !== '' ? trim($this->segment) : null,
        ]);

        if (! $response['ok']) {
            $this->notifyError($response['error'] ?? 'Failed to generate campaign copy.');

            return;
        }

        $campaign = $response['data']['campaign'] ?? null;
        if (! is_array($campaign)) {
            $this->notifyError('AI engine response is missing campaign payload.');

            return;
        }

        $this->generatedCampaign = $campaign;
        $this->generatedCampaignId = (string) ($campaign['campaignId'] ?? '');
        $this->notifySuccess('Campaign copy generated.');
        $this->loadDispatchRows();
    }

    public function publishCampaign(CartosApiClient $api): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot publish campaigns.');

            return;
        }

        if ($this->generatedCampaign === [] || $this->generatedCampaignId === '') {
            $this->notifyError('Generate campaign copy first.');

            return;
        }

        $messages = $this->generatedCampaign['activeVersion']['messages'] ?? [];
        if (! is_array($messages) || $messages === []) {
            $this->notifyError('No channel messages found in generated campaign.');

            return;
        }

        $eventId = is_numeric($this->selectedEventId) ? (int) $this->selectedEventId : null;
        foreach ($messages as $message) {
            $channel = (string) ($message['channel'] ?? '');
            if (! in_array($channel, $this->selectedChannels(), true)) {
                continue;
            }

            $recipient = $this->recipientForChannel($channel);
            if ($recipient === '') {
                DemoChannelDispatch::query()->create([
                    'demo_product_event_id' => $eventId,
                    'campaign_id' => $this->generatedCampaignId,
                    'channel' => $channel,
                    'recipient' => 'missing',
                    'status' => 'failed_validation',
                    'headline' => (string) ($message['headline'] ?? ''),
                    'body' => (string) ($message['body'] ?? ''),
                    'cta' => (string) ($message['cta'] ?? ''),
                    'last_error' => sprintf('Recipient is required for %s.', $channel),
                    'payload' => $message,
                    'created_by_user_id' => Auth::id(),
                ]);
                continue;
            }

            $body = trim(sprintf(
                "%s\n\n%s\n\nCTA: %s",
                (string) ($message['headline'] ?? ''),
                (string) ($message['body'] ?? ''),
                (string) ($message['cta'] ?? '')
            ));

            $payload = [
                'channel' => $channel,
                'to' => $recipient,
                'subject' => $channel === 'email' ? (string) ($message['headline'] ?? 'Campaign update') : null,
                'body' => $body,
                'metadata' => [
                    'campaignId' => $this->generatedCampaignId,
                    'eventId' => (string) ($eventId ?? ''),
                ],
            ];

            $send = $api->sendMessage($payload);
            $status = $send['ok'] ? ((string) ($send['data']['status'] ?? 'queued')) : 'failed_send';
            DemoChannelDispatch::query()->create([
                'demo_product_event_id' => $eventId,
                'campaign_id' => $this->generatedCampaignId,
                'channel' => $channel,
                'recipient' => $recipient,
                'status' => $status,
                'message_id' => (string) ($send['data']['messageId'] ?? ''),
                'headline' => (string) ($message['headline'] ?? ''),
                'body' => (string) ($message['body'] ?? ''),
                'cta' => (string) ($message['cta'] ?? ''),
                'last_error' => $send['ok'] ? null : ($send['error'] ?? 'Failed to queue message'),
                'payload' => $payload,
                'response' => $send['data'] ?? [],
                'created_by_user_id' => Auth::id(),
            ]);
        }

        $this->refreshDeliveryStatuses($api);
        $this->notifySuccess('Campaign messages dispatched to selected channels.');
    }

    public function refreshDeliveryStatuses(CartosApiClient $api): void
    {
        $query = DemoChannelDispatch::query()->latest('id')->limit(50);
        if ($this->generatedCampaignId !== '') {
            $query->where('campaign_id', $this->generatedCampaignId);
        }

        /** @var \Illuminate\Support\Collection<int, DemoChannelDispatch> $rows */
        $rows = $query->get();
        foreach ($rows as $row) {
            if (! $row->message_id) {
                continue;
            }
            $status = $api->messageStatus($row->message_id);
            if (! $status['ok']) {
                continue;
            }
            $message = $status['data']['message'] ?? null;
            if (! is_array($message)) {
                continue;
            }
            $row->update([
                'status' => (string) ($message['status'] ?? $row->status),
                'attempts' => (int) ($message['attempts'] ?? $row->attempts),
                'provider_message_id' => (string) ($message['providerMessageId'] ?? $row->provider_message_id),
                'last_error' => isset($message['lastError']) ? (string) $message['lastError'] : $row->last_error,
                'response' => $message,
            ]);
        }

        $this->loadDispatchRows();
    }

    public function updatedSelectedEventId(): void
    {
        $this->generatedCampaign = [];
        $this->generatedCampaignId = '';
        $this->loadDispatchRows();
    }

    private function loadAvailableEvents(): void
    {
        $this->availableEvents = DemoProductEvent::query()
            ->latest('id')
            ->limit(30)
            ->get()
            ->toArray();
    }

    private function loadDispatchRows(): void
    {
        $query = DemoChannelDispatch::query()->latest('id')->limit(30);
        if ($this->generatedCampaignId !== '') {
            $query->where('campaign_id', $this->generatedCampaignId);
        }
        $this->dispatchRows = $query->get()->toArray();
    }

    private function selectedEvent(): ?array
    {
        if (! is_numeric($this->selectedEventId)) {
            return null;
        }

        return DemoProductEvent::query()->find((int) $this->selectedEventId)?->toArray();
    }

    private function selectedChannels(): array
    {
        $channels = [];
        if ($this->useEmail) {
            $channels[] = 'email';
        }
        if ($this->useTelegram) {
            $channels[] = 'telegram';
        }
        if ($this->useDiscord) {
            $channels[] = 'discord';
        }
        if ($this->useWhatsapp) {
            $channels[] = 'whatsapp';
        }

        return $channels;
    }

    private function recipientForChannel(string $channel): string
    {
        return match ($channel) {
            'email' => trim($this->emailRecipient),
            'telegram' => trim($this->telegramRecipient),
            'discord' => trim($this->discordRecipient),
            'whatsapp' => trim($this->whatsappRecipient),
            default => '',
        };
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
