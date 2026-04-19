# Commerce Core (`commerce-core`)

Medusa v2 backend for CartOS commerce primitives (products, variants, orders, etc.).

## Purpose

- Provide commerce APIs and admin workflows (Medusa Admin UI is **disabled** here because CartOS uses `apps/admin-panel` as the primary admin surface).
- Emit domain events to the orchestration layer (`apps/event-engine`) when products/variants are created.

## Run locally

1. Install **PostgreSQL** locally, create a database (for example `cartos`), and copy `.env.example` to `.env` with a matching `DATABASE_URL`.
2. From repo root, wait for Postgres then migrate:

```bash
npm run db:migrate
npm run dev --workspace=@cartos/commerce-core
```

(`npm run db:migrate` runs `scripts/wait-for-postgres.mjs` then `medusa db:migrate`. Use `SKIP_DB_WAIT=1` to skip the wait step.)

When the server is up, **`GET http://127.0.0.1:9000/__cartos/health`** (or your `PORT`) returns `{ "ok": true, "service": "@cartos/commerce-core" }`.

## Notes

- Ensure `EVENT_ENGINE_URL` points at a running `event-engine` instance if you want outbound webhooks to succeed.
