# CartOS (working name)

CartOS is an **AI-driven commerce and marketing platform** monorepo. It is intentionally **modular** so each app can be extracted into an independent deployable service later without rewriting the domain contracts.

## Architecture (high level)

```text
                    ┌───────────────────┐
                    │   commerce-core   │
                    │ (Medusa / APIs)   │
                    └─────────┬─────────┘
                              │ HTTP: domain events (JSON)
                              v
                    ┌───────────────────┐
                    │    event-engine   │
                    │ (NestJS + BullMQ) │
                    └─────────┬─────────┘
                              │ queue workers
                              v
                    ┌───────────────────┐
                    │     ai-engine     │
                    │ (Ollama + prompts)│
                    └─────────┬─────────┘
                              │
        ┌─────────────────────┼──────────────────────┐
        v                     v                      v
┌───────────────┐    ┌────────────────┐    ┌────────────────┐
│messaging-     │    │ payments       │    │ mcp-server     │
│gateway        │    │ (Stripe)       │    │ (tooling)      │
└───────────────┘    └────────────────┘    └────────────────┘

┌────────────────┐    ┌────────────────┐
│ admin-panel    │    │ auth-server    │
│ Laravel/Filament│   │ OAuth2 (CC)   │
└────────────────┘    └────────────────┘
```

## Monorepo layout

- `apps/`: deployable services and UIs
- `packages/`: shared libraries (types, schemas, prompts, SDK boundaries)

## Prerequisites

- Node.js **20+** (CI uses 22)
- **npm** (workspaces + `package-lock.json`; CI uses `npm ci`). Root **`packageManager`** is set so **Turbo** can resolve workspaces; align it to your `npm -v` if Corepack complains.
- **PostgreSQL** and **Redis** installed and running on **localhost** (defaults: Postgres `127.0.0.1:5432`, Redis `127.0.0.1:6379`)
- PHP **8.3+** + Composer (for `apps/admin-panel`)

## Setup

1. Install dependencies:

```bash
npm install
composer install --working-dir=apps/admin-panel
```

2. Copy environment templates:

```bash
copy apps\\commerce-core\\.env.example apps\\commerce-core\\.env
copy apps\\event-engine\\.env.example apps\\event-engine\\.env
copy apps\\ai-engine\\.env.example apps\\ai-engine\\.env
```

On macOS/Linux, use `cp` instead of `copy`.

3. Initialize databases:

- **Medusa**: from repo root run `npm run db:migrate` (waits for Postgres TCP, then runs `medusa db:migrate`). See `apps/commerce-core/README.md`.
- **Laravel**: `apps/admin-panel` ships with SQLite by default; migrations already ran on `composer create-project` in this scaffold.

## Commands

```bash
npm run dev
npm run build
npm run lint
npm run db:wait      # optional: wait for Postgres only
npm run db:migrate   # wait for Postgres + Medusa migrations
```

**Run all app dev servers:** from repo root, **`npm run dev`** (Turbo runs every `dev` under `apps/*`; each app runs **`kill-port`** for its own port before starting). In Cursor use **Tasks: Run Task** → **CartOS: npm dev (turbo, all apps)**. **`.\setup.ps1`** runs an optional root port sweep then prints hints; **`.\setup.ps1 -ExternalWindows`** / **`-WindowsTerminal`** still spawn separate OS terminals if you want that.

On Windows you can also run `powershell -File scripts/wait-for-postgres.ps1` (same behavior as `npm run db:wait`).

Set **`SKIP_DB_WAIT=1`** if you do not want the wait step (for example in automation where Postgres is guaranteed up).

## Local service ports

Each app binds a fixed default port (override with `PORT` where noted). **`GET /__cartos/health`** returns JSON `{ "ok": true, "service": "…" }` so you can sanity-check a running process (plus **`GET /health`** on the small Express services).

| Workspace | Default port | Health URL |
| --- | ---: | --- |
| `@cartos/commerce-core` (Medusa) | **9000** (`PORT`) | `http://127.0.0.1:9000/__cartos/health` |
| `@cartos/event-engine` (NestJS) | **3001** | `http://127.0.0.1:3001/__cartos/health` |
| `@cartos/ai-engine` | **3002** | `http://127.0.0.1:3002/__cartos/health` |
| `@cartos/messaging-gateway` | **3003** | `http://127.0.0.1:3003/__cartos/health` |
| `@cartos/payments` | **3004** | `http://127.0.0.1:3004/__cartos/health` |
| `@cartos/auth-server` | **3005** | `http://127.0.0.1:3005/__cartos/health` |
| `@cartos/mcp-server` | **3006** (`MCP_HEALTH_PORT`; MCP tools stay on **stdio**) | `http://127.0.0.1:3006/__cartos/health` |
| `@cartos/admin-panel` (Laravel + Filament) | **8000** (PHP); **5173** (Vite dev, when Vite is running) | `http://127.0.0.1:8000/__cartos/health` |

**Admin panel (Filament + Vite):** Filament relies on Laravel’s Vite integration for front-end assets. Use one of these patterns:

1. **Monorepo Turbo (typical):** from the repo root, `npm run dev` starts `@cartos/admin-panel` with **`npm run dev` in that workspace**, which runs **PHP `artisan serve` on 8000 and Vite on 5173** together (`concurrently`).
2. **Full Laravel stack (optional):** from `apps/admin-panel`, run **`composer run dev`** for PHP server, queue worker, `pail` logs, and Vite in one terminal (the Composer script invokes **`npm run dev:vite`** so it does not recurse into the workspace `dev` script).

After `npm install`, if `apps/admin-panel` dependencies were not installed yet, run **`npm install`** again from the repo root so Vite and `concurrently` are available to that workspace. **`vite` is duplicated in the root `devDependencies`** on purpose so npm hoisting can always resolve `vite` next to the hoisted `laravel-vite-plugin` when you run builds from `apps/admin-panel`.

## How services communicate (event-driven)

The canonical event payloads live in `@cartos/event-schema` (`packages/event-schema`).

Today’s scaffolded “happy path” wiring:

1. `commerce-core` emits `product.created` / `variant.created` (mapped from Medusa’s `product-variant.created`) to `event-engine` via HTTP.
2. `event-engine` validates the payload with `parseCartEvent()` and enqueues a BullMQ job.
3. A worker forwards the job to `ai-engine` (`POST /internal/process`), which logs a concise preview of generated strategy/message output.

This is intentionally small: it proves cross-service contracts and queue-based orchestration without committing to a specific broker taxonomy yet.

## MCP + auth (scaffold notes)

- `apps/mcp-server` exposes tools over **stdio** using `@modelcontextprotocol/sdk`, and a small **HTTP** listener on **3006** (by default) for **`GET /__cartos/health`** only.
- `apps/auth-server` implements a minimal **`client_credentials`** token endpoint suitable for machine-to-machine calls (opaque access tokens).

## Future roadmap: microservices extraction

- Keep **contracts** (`@cartos/event-schema`, `@cartos/shared-types`) stable and versioned.
- Treat each `apps/*` service as a bounded context with its own deploy artifact.
- Replace synchronous HTTP calls with a broker (Kafka/NATS/Rabbit) when cross-service load and ordering requirements outgrow webhooks + Redis queues.

## Bonus: trigger the demo event flow (no Medusa required)

With **Redis** running and these services started (`event-engine`, `ai-engine`):

**PowerShell** (JSON quoting is painful with `curl.exe`; `Invoke-RestMethod` is the reliable option)

```powershell
$body = '{"type":"product.created","source":"curl-demo","data":{"id":"prod_demo","title":"Demo","variants":[]}}'
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3001/webhooks/commerce" -ContentType "application/json" -Body $body
```

**bash**

```bash
curl -sS -X POST "http://127.0.0.1:3001/webhooks/commerce" \
  -H "content-type: application/json" \
  -d '{"type":"product.created","source":"curl-demo","data":{"id":"prod_demo","title":"Demo","variants":[]}}'
```

You should see a log line from `ai-engine` containing `processed event`.
