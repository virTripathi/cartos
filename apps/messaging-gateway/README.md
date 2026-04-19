# Messaging Gateway (`messaging-gateway`)

HTTP service that centralizes outbound + inbound messaging across channels.

## Purpose

- Provide a stable internal API (`POST /messages/send`) for other services.
- Keep channel integrations behind adapter classes:
  - `whatsapp.service.ts`
  - `telegram.service.ts`
  - `email.service.ts`
  - `discord.service.ts`
- Support queue-based processing with retries, exponential backoff, and DLQ replay.
- Track lifecycle states (`queued`, `sending`, `sent`, `delivered`, `failed`, `dead_letter`).
- Normalize inbound provider webhooks and route events into workflow ingestion endpoint.

## Run locally

1. Copy `.env.example` to `.env`.
2. From repo root:

```bash
npm run dev --workspace=@cartos/messaging-gateway
```

## Main endpoints

- `POST /messages/send` enqueue outbound message with idempotency support.
- `GET /messages/:messageId` fetch a message record with status and attempts.
- `GET /messages?status=...` list message records by lifecycle status.
- `GET /messages/dlq` inspect dead-letter records.
- `POST /messages/:messageId/replay` replay dead-letter messages.
- `GET /__cartos/metrics` queue depth + status counts (`x-cartos-auth-token` optional).
- `POST /webhooks/whatsapp|telegram|email|discord` inbound channel ingestion.
