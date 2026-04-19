# CartOS Developer Runbook

This runbook helps developers understand what is implemented, how to start the platform locally, and what to verify before building new stories.

## 1) Implementation Snapshot

The current platform has the following major epics delivered:

- `SCRUM-6` Event & Orchestration Engine (`apps/event-engine`)
- `SCRUM-7` AI Agent Engine (`apps/ai-engine`)
- `SCRUM-98` Messaging Gateway (`apps/messaging-gateway`)
- `SCRUM-9` MCP Server (`apps/mcp-server`)
- `SCRUM-10` Payments & Checkout (`apps/payments`)
- `SCRUM-11` Admin Panel & Analytics (`apps/admin-panel`)

Detailed implementation docs:

- `docs/SCRUM-10_PAYMENTS_IMPLEMENTATION.md`
- `docs/SCRUM-11_ADMIN_ANALYTICS_IMPLEMENTATION.md`
- `docs/GETTING_STARTED.md`

## 2) Service Map and Ports

- `commerce-core`: `9000`
- `event-engine`: `3001`
- `ai-engine`: `3002`
- `messaging-gateway`: `3003`
- `payments`: `3004`
- `auth-server`: `3005`
- `mcp-server`: `3006`
- `admin-panel`: `8000` (Filament at `/admin`)

## 3) Prerequisites

- Node.js `20+` (Node 22 LTS recommended)
- npm
- PHP `8.3+` and Composer
- PostgreSQL and Redis running locally

## 4) Setup

From repository root:

```bash
npm install
composer install --working-dir=apps/admin-panel
npm run db:migrate
```

Create env files where needed:

- `apps/commerce-core/.env`
- `apps/event-engine/.env`
- `apps/ai-engine/.env`
- `apps/mcp-server/.env`
- `apps/payments/.env`
- `apps/auth-server/.env`
- `apps/admin-panel/.env`

Use each `*.env.example` as template.

## 5) Start the Platform

Start everything:

```bash
npm run dev
```

Useful targeted starts:

```bash
npm run dev:core
npm run dev:admin
npm run dev --workspace=@cartos/payments
npm run dev --workspace=@cartos/ai-engine
```

For admin panel only:

```bash
composer run dev --working-dir=apps/admin-panel
```

## 6) Health Checks

Open these URLs after startup:

- `http://127.0.0.1:9000/__cartos/health`
- `http://127.0.0.1:3001/__cartos/health`
- `http://127.0.0.1:3002/__cartos/health`
- `http://127.0.0.1:3004/__cartos/health`
- `http://127.0.0.1:3005/__cartos/health`
- `http://127.0.0.1:3006/__cartos/health`
- `http://127.0.0.1:8000/__cartos/health`

Admin UI:

- `http://127.0.0.1:8000/admin`

## 7) Critical Environment Settings

### AI Engine

- `DASHBOARD_AUTH_TOKEN` must match any dashboard client using `/__cartos/*`.

### MCP Server

- `MCP_BOOTSTRAP_API_KEY` is required for secure MCP access.
- If using analytics in admin panel, set `CARTOS_MCP_API_KEY` in `apps/admin-panel/.env`.

### Admin Panel (SCRUM-11)

Set:

- `CARTOS_EVENT_ENGINE_URL`
- `CARTOS_AI_ENGINE_URL`
- `CARTOS_PAYMENTS_URL`
- `CARTOS_AUTH_URL`
- `CARTOS_MCP_URL`
- `CARTOS_AI_DASHBOARD_TOKEN`
- `CARTOS_MCP_API_KEY`

## 8) Build/Test Commands

From repo root:

```bash
npm run build
npm run lint
```

Admin panel tests:

```bash
php artisan test --working-dir=apps/admin-panel
```

## 9) Known Current Limitations

- Several services use in-memory stores for operational data (for example payments transaction and usage storage), so data resets on restart.
- Production rollout should replace in-memory state with persistent storage where not already done.

## 10) Suggested Workflow for New Stories

1. Read related epic implementation docs in `docs/`.
2. Confirm local env values and service health endpoints.
3. Implement changes with service-level build/test.
4. Validate cross-service behavior through `admin-panel` operations view.
5. Update docs in `docs/` and Jira story comments with file references.
