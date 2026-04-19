# Step 1 - Product Creation and Event Trigger UX

## Outcome

A user can create a product from the Laravel admin panel and immediately see that an event was emitted and accepted by the event engine.

## Why this step first

- It creates a reliable visual entry point for the whole demo.
- It removes dependency on manual webhook/CLI test calls.
- It gives a clear "start action" that business users understand.

## User flow

1. Open Admin Panel -> "Product Studio" page.
2. Fill product form (title, description, SKU, price, channel intent).
3. Click "Create Product and Trigger Campaign".
4. See:
   - Product created confirmation.
   - Event status badge (`queued`, `accepted`, `failed`).
   - Event ID and timestamp.

## UI to build

- New Filament page: `Product Studio`.
- Product creation form with minimal required fields.
- "Recent demo events" table with status and retry action.
- Inline toast notifications for success/failure.

## Backend work

- Admin panel service endpoint to create product (to `commerce-core`).
- On success, send `product.created` event to `event-engine`.
- Persist event status in admin-panel DB (small local table for demo observability).
- Add idempotency key for repeated clicks.

## Acceptance criteria

- Product is visible in commerce data store.
- Event appears in event history table in under 3 seconds.
- Failure states are shown in UI with actionable message.
- Re-click does not create duplicate events when idempotency key matches.

## Risks and mitigations

- Commerce API instability -> add timeout + user-friendly retry.
- Event-engine transient errors -> keep retry button and status history.

## Deliverables

- Filament `Product Studio` page.
- Event history model/migration in admin panel.
- Service integration methods (`createProduct`, `triggerProductCreatedEvent`).
