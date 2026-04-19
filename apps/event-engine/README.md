# Event Engine (`event-engine`)

NestJS service responsible for **ingesting commerce webhooks** and **orchestrating asynchronous processing** via BullMQ/Redis.

## Purpose

- `POST /webhooks/commerce`: validates payloads using `@cartos/event-schema`
- Enqueues durable jobs for downstream processing
- Routes events to one or many consumers using config-driven rules
- Executes simple workflow steps (`delay`, `dispatch`) from config
- Applies Redis-backed idempotency keys to suppress duplicate deliveries
- Tracks execution history per workflow run in Redis

## Run locally

1. Install and start **Redis** locally (default `127.0.0.1:6379`), or set `REDIS_HOST` / `REDIS_PORT` in `.env`.
2. Copy `.env.example` to `.env`.
3. From repo root:

```bash
npm run dev --workspace=@cartos/event-engine

## Environment knobs

- `EVENT_DEDUPE_WINDOW_SECONDS` (default `3600`): duplicate suppression window
- `CART_EVENTS_QUEUE_ATTEMPTS` (default `5`): worker retry attempts
- `CART_EVENTS_QUEUE_BACKOFF_MS` (default `2000`): exponential backoff base delay
- `EVENT_ROUTING_RULES_JSON`: optional route rules by event type
- `EVENT_HTTP_CONSUMERS_JSON`: optional dynamic HTTP consumer registrations
- `EVENT_WORKFLOWS_JSON`: optional workflow definitions (`delay` + `dispatch` steps)
- `WORKFLOW_HISTORY_TTL_SECONDS` / `WORKFLOW_HISTORY_MAX_ITEMS`: Redis history retention
```
