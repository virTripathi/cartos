# Step 2 - AI Copy Generation and Channel Dispatch UX

## Outcome

After a product event is accepted, users can visually track AI copy generation and publishing progress across selected channels.

## User flow

1. Open "Campaign Pipeline" page in Admin Panel.
2. Select an event/product from Step 1.
3. Click "Generate Campaign Copy".
4. See generated copy variants (`headline`, `body`, `cta`).
5. Choose channels (email, Discord, Telegram, WhatsApp, etc.).
6. Click "Publish".
7. See per-channel delivery status.

## UI to build

- New Filament page: `Campaign Pipeline`.
- Split layout:
  - Left: event + product context.
  - Center: AI generation output cards.
  - Right: channel checklist + publish action.
- Status timeline component:
  - `event_received`
  - `ai_generated`
  - `queued_for_delivery`
  - `delivered` / `failed`

## Backend work

- `event-engine` forwards event to `ai-engine` with deterministic payload.
- `ai-engine` calls Ollama, stores generation artifacts.
- `messaging-gateway` receives standardized dispatch payload.
- Admin panel polls or subscribes for status updates.

## Demo-first implementation notes

- Add "Demo Mode" in admin panel:
  - if real channel credentials are missing, route to simulated delivery sink.
- Keep full payload in history for replay.
- Support "Regenerate copy" action with variant numbering.

## Acceptance criteria

- AI copy appears in UI within target SLA (e.g., <10s local).
- User can publish to at least 2 channels from UI.
- Each channel shows independent status and response.
- Failures include visible cause and retry option.

## Deliverables

- Filament `Campaign Pipeline` page.
- Stored campaign generation history.
- Channel dispatch API contract shared across services.
