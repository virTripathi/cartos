<?php

namespace App\Filament\Pages;

use App\Enums\AdminRole;
use App\Models\DemoProductEvent;
use App\Support\CartosApiClient;
use BackedEnum;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use UnitEnum;

class ProductStudio extends Page
{
    protected static string | BackedEnum | null $navigationIcon = 'heroicon-o-sparkles';

    protected static ?string $navigationLabel = 'Product Studio';

    protected static string | UnitEnum | null $navigationGroup = 'Mercury Control Plane';

    protected static ?int $navigationSort = 0;

    protected string $view = 'filament.pages.product-studio';

    public string $productTitle = '';

    public string $sku = '';

    public string $priceMinor = '';

    public string $channelIntent = 'email';

    public array $recentEvents = [];

    public function mount(): void
    {
        $this->loadRecentEvents();
    }

    public function createProductAndTrigger(CartosApiClient $api): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot create products or trigger events.');

            return;
        }

        if (trim($this->productTitle) === '') {
            $this->notifyError('Product title is required.');

            return;
        }

        if ($this->priceMinor !== '' && (! is_numeric($this->priceMinor) || (int) $this->priceMinor < 0)) {
            $this->notifyError('Price must be a positive integer in minor units.');

            return;
        }

        $title = trim($this->productTitle);
        $sku = trim($this->sku);
        $channelIntent = trim($this->channelIntent);
        $priceMinor = $this->priceMinor === '' ? null : (int) $this->priceMinor;
        $handleBase = $sku !== '' ? sprintf('%s-%s', $title, $sku) : $title;
        $handle = Str::slug($handleBase);
        if ($handle === '') {
            $handle = 'demo-product-'.Str::lower(Str::random(8));
        }

        $fingerprint = hash('sha256', implode('|', [$title, $sku, (string) $priceMinor, $channelIntent]));
        $existing = DemoProductEvent::query()
            ->where('request_fingerprint', $fingerprint)
            ->where('created_at', '>=', now()->subSeconds(30))
            ->latest('id')
            ->first();

        if ($existing) {
            $this->notifyError(sprintf('Duplicate request blocked. Reusing recent event %s.', $existing->idempotency_key));
            $this->loadRecentEvents();

            return;
        }

        $event = DemoProductEvent::query()->create([
            'request_fingerprint' => $fingerprint,
            'idempotency_key' => 'admin-panel:product.created:'.Str::uuid()->toString(),
            'event_type' => 'product.created',
            'product_title' => $title,
            'product_handle' => $handle,
            'sku' => $sku !== '' ? $sku : null,
            'price_minor' => $priceMinor,
            'channel_intent' => $channelIntent !== '' ? $channelIntent : null,
            'status' => 'creating_product',
            'created_by_user_id' => Auth::id(),
        ]);

        $productResponse = $api->createProduct([
            'title' => $title,
            'handle' => $handle,
        ]);

        if (! $productResponse['ok']) {
            $event->update([
                'status' => 'failed_create_product',
                'error_message' => $productResponse['error'] ?? 'Failed to create product',
                'trigger_response' => $productResponse['data'] ?? [],
            ]);
            $this->notifyError($event->error_message ?? 'Failed to create product.');
            $this->loadRecentEvents();

            return;
        }

        $productId = (string) ($productResponse['data']['id'] ?? '');
        $productTitle = (string) ($productResponse['data']['title'] ?? $title);

        $triggerResponse = $api->triggerWorkflow([
            'type' => 'product.created',
            'source' => 'admin-panel',
            'eventId' => $event->idempotency_key,
            'idempotencyKey' => $event->idempotency_key,
            'data' => [
                'id' => $productId !== '' ? $productId : ('prod_'.$event->id),
                'title' => $productTitle,
                'variants' => $sku !== ''
                    ? [['id' => 'var_'.$event->id, 'sku' => $sku, 'title' => $productTitle]]
                    : [],
            ],
        ]);

        if (! $triggerResponse['ok']) {
            $event->update([
                'status' => 'failed_trigger_event',
                'product_id' => $productId !== '' ? $productId : null,
                'error_message' => $triggerResponse['error'] ?? 'Failed to trigger product.created event',
                'trigger_response' => $triggerResponse['data'] ?? [],
            ]);
            $this->notifyError($event->error_message ?? 'Failed to trigger event.');
            $this->loadRecentEvents();

            return;
        }

        $event->update([
            'status' => 'accepted',
            'product_id' => $productId !== '' ? $productId : null,
            'duplicate' => (bool) ($triggerResponse['data']['duplicate'] ?? false),
            'trigger_response' => $triggerResponse['data'] ?? [],
            'error_message' => null,
        ]);

        $this->productTitle = '';
        $this->sku = '';
        $this->priceMinor = '';
        $this->channelIntent = 'email';

        $this->notifySuccess('Product created and product.created event accepted.');
        $this->loadRecentEvents();
    }

    public function retryEvent(int $eventId, CartosApiClient $api): void
    {
        if (! $this->role()->canOperate()) {
            $this->notifyError('Your role cannot retry events.');

            return;
        }

        $event = DemoProductEvent::query()->find($eventId);
        if (! $event) {
            $this->notifyError('Event record not found.');

            return;
        }

        if ($event->product_id === null) {
            $this->notifyError('Cannot retry because product ID is missing.');

            return;
        }

        $response = $api->triggerWorkflow([
            'type' => 'product.created',
            'source' => 'admin-panel',
            'eventId' => $event->idempotency_key,
            'idempotencyKey' => $event->idempotency_key,
            'data' => [
                'id' => $event->product_id,
                'title' => $event->product_title,
                'variants' => $event->sku
                    ? [['id' => 'var-'.$event->id, 'sku' => $event->sku, 'title' => $event->product_title]]
                    : [],
            ],
        ]);

        if (! $response['ok']) {
            $event->update([
                'status' => 'failed_retry_event',
                'error_message' => $response['error'] ?? 'Retry failed',
                'trigger_response' => $response['data'] ?? [],
            ]);
            $this->notifyError($event->error_message ?? 'Retry failed.');
            $this->loadRecentEvents();

            return;
        }

        $event->update([
            'status' => 'accepted',
            'duplicate' => (bool) ($response['data']['duplicate'] ?? false),
            'error_message' => null,
            'trigger_response' => $response['data'] ?? [],
        ]);
        $this->notifySuccess('Event retriggered successfully.');
        $this->loadRecentEvents();
    }

    private function loadRecentEvents(): void
    {
        $this->recentEvents = DemoProductEvent::query()
            ->latest('id')
            ->limit(20)
            ->get()
            ->toArray();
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
