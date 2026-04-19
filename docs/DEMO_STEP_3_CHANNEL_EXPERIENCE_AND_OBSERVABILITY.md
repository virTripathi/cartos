# Step 3 - Channel Experience and Demo Observability

## Outcome

The demo becomes operator-friendly: users can see delivery evidence, troubleshoot quickly, and recover from failures without terminal access.

## User flow

1. Open "Delivery Center" page.
2. Filter by campaign/event/channel/status.
3. Inspect delivery payloads and provider responses.
4. Retry failed sends or replay a campaign.
5. Export/share a summary for stakeholders.

## UI to build

- New Filament page: `Delivery Center`.
- Data table with:
  - campaign id
  - channel
  - recipient/target
  - status
  - latency
  - provider response snippet
- Detail drawer:
  - request body
  - normalized response
  - error reason
  - retry action

## Backend work

- Standardize channel adapter response schema.
- Persist delivery attempts in `messaging-gateway` (or mirrored analytics table).
- Add replay endpoint for campaign delivery.
- Add lightweight alerting for repeated failures.

## Reliability checklist for live demos

- Seed script for deterministic demo data.
- Pre-flight diagnostics panel in admin:
  - Ollama reachable
  - channel credentials present/missing
  - auth server health
  - mcp-server health
- One-click "Reset demo state" action (safe data subset only).

## Acceptance criteria

- Non-technical user can identify why a channel failed.
- Retry from UI updates status correctly.
- At least one successful and one failed channel case are demonstrable.
- No CLI required to observe or recover normal demo failures.

## Deliverables

- Filament `Delivery Center` page.
- Unified delivery history model and API.
- Demo readiness checklist embedded in admin UI.
