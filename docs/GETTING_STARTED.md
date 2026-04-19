# CartOS Getting Started

This guide covers dependency installation and local usage for the CartOS monorepo.

## 1) Prerequisites

- Node.js `20+` (recommended: Node 22 LTS)
- npm (workspace-aware, repo uses `package-lock.json`)
- PostgreSQL running locally (default expected: `127.0.0.1:5432`)
- Redis running locally (default expected: `127.0.0.1:6379`)
- PHP `8.3+` and Composer (for `apps/admin-panel`)

## 2) Install Dependencies

From repo root:

```bash
npm install
composer install --working-dir=apps/admin-panel
```

## 3) Create Environment Files

Copy env templates:

### Windows PowerShell

```powershell
Copy-Item apps\commerce-core\.env.example apps\commerce-core\.env
Copy-Item apps\event-engine\.env.example apps\event-engine\.env
Copy-Item apps\ai-engine\.env.example apps\ai-engine\.env
Copy-Item apps\mcp-server\.env.example apps\mcp-server\.env
```

### macOS/Linux

```bash
cp apps/commerce-core/.env.example apps/commerce-core/.env
cp apps/event-engine/.env.example apps/event-engine/.env
cp apps/ai-engine/.env.example apps/ai-engine/.env
cp apps/mcp-server/.env.example apps/mcp-server/.env
```

### Minimum values to verify

- `apps/commerce-core/.env`
  - `DATABASE_URL` must match your local Postgres DB
  - optional but recommended for queue worker: `REDIS_URL=redis://127.0.0.1:6379`
- `apps/event-engine/.env`
  - `REDIS_HOST`, `REDIS_PORT`
  - `AI_ENGINE_URL=http://127.0.0.1:3002`
  - optional reliability knobs:
    - `EVENT_DEDUPE_WINDOW_SECONDS=3600`
    - `CART_EVENTS_QUEUE_ATTEMPTS=5`
    - `CART_EVENTS_QUEUE_BACKOFF_MS=2000`
    - `WORKFLOW_HISTORY_TTL_SECONDS=604800`
    - `WORKFLOW_HISTORY_MAX_ITEMS=500`
    - `EVENT_ROUTING_RULES_JSON=[...]`
    - `EVENT_HTTP_CONSUMERS_JSON=[...]`
    - `EVENT_WORKFLOWS_JSON=[...]`
- `apps/ai-engine/.env`
  - `OLLAMA_BASE_URL=http://127.0.0.1:11434`
  - `OLLAMA_MODEL=llama3.2`
  - `AI_PROVIDER=auto` (`ollama`, `huggingface`, or `auto`)
  - `HF_API_TOKEN` and `HF_MODEL` for Hugging Face inference
  - `DASHBOARD_AUTH_TOKEN` for `/__cartos/*` dashboard APIs
  - optional reliability/context knobs:
    - `AI_TIMEOUT_MS=35000`
    - `AI_CIRCUIT_MAX_FAILURES=3`
    - `AI_CIRCUIT_COOLDOWN_MS=30000`
    - `COMMERCE_CORE_BASE_URL=http://127.0.0.1:9000`
    - `AI_CONTEXT_CACHE_TTL_MS=45000`
    - `PROMPT_VERSION_STRATEGY`, `PROMPT_VERSION_MESSAGE`, `PROMPT_VERSION_REFINEMENT`
    - optional prompt overrides: `PROMPT_TEMPLATE_STRATEGY`, `PROMPT_TEMPLATE_MESSAGE`, `PROMPT_TEMPLATE_REFINEMENT`
- `apps/mcp-server/.env`
  - `MCP_BOOTSTRAP_API_KEY` (required for auth to tools/resources)
  - `MCP_DEFAULT_RPM` and `MCP_BOOTSTRAP_RPM` for throttling
  - `COMMERCE_CORE_URL`, `EVENT_ENGINE_URL`, `AI_ENGINE_URL`
  - `AI_ENGINE_DASHBOARD_TOKEN` (used to fetch campaigns)
  - `COMMERCE_MCP_API_TOKEN` (if commerce MCP route is protected)
  - `REDIS_URL` (optional, enables distributed rate limiting)

## 4) Database Migration

From repo root:

```bash
npm run db:migrate
```

This waits for Postgres and then runs Medusa migrations for `commerce-core`.

## 5) Run the Project

Run all apps in dev mode:

```bash
npm run dev
```

Useful focused commands:

```bash
npm run dev:core
npm run dev:admin
```

## 6) Build and Lint

From repo root:

```bash
npm run build
npm run lint
```

## 7) Health Endpoints

After startup, check:

- `http://127.0.0.1:9000/__cartos/health` (`commerce-core`)
- `http://127.0.0.1:3001/__cartos/health` (`event-engine`)
- `http://127.0.0.1:3001/__cartos/workflows/{executionId}` (`event-engine` history lookup)
- `http://127.0.0.1:3002/__cartos/health` (`ai-engine`)
- `http://127.0.0.1:3002/__cartos/campaigns` (`ai-engine`, requires `x-cartos-auth-token` + `x-cartos-role`)
- `http://127.0.0.1:3002/__cartos/workflows` (`ai-engine`, dashboard graph payload)
- `http://127.0.0.1:3003/__cartos/health` (`messaging-gateway`)
- `http://127.0.0.1:3004/__cartos/health` (`payments`)
- `http://127.0.0.1:3005/__cartos/health` (`auth-server`)
- `http://127.0.0.1:3006/__cartos/health` (`mcp-server`)
- `http://127.0.0.1:3006/__cartos/discovery` (`mcp-server` discovery catalog)
- `http://127.0.0.1:3006/__cartos/stream` (`mcp-server` SSE updates; requires `x-cartos-api-key`)
- `http://127.0.0.1:3006/__cartos/analytics` (`mcp-server` usage metrics; requires `x-cartos-api-key`)
- `http://127.0.0.1:8000/__cartos/health` (`admin-panel`)

## 8) Notes for the New Commerce-Core Marketing Flow

The latest `commerce-core` implementation includes:

- product/variant lifecycle event subscribers
- queue processing with retry and dead-letter persistence
- campaign persistence and scheduling support
- MCP-compatible endpoint: `GET /mcp/products/latest`

Optional environment flags in `apps/commerce-core/.env`:

- `CARTOS_MARKETING_WORKER=true`
- `CARTOS_OUTBOUND_CHANNELS=email,telegram,discord,whatsapp`
- `CARTOS_OUTBOUND_RPM=60`
- `MCP_API_TOKEN=...` (protects `/mcp/products/latest`)

If `REDIS_URL` is missing, queue-backed features run in a reduced mode.

## 9) AI-Engine API Smoke Test (curl + Postman)

### Postman collection

Import:

- `docs/postman/cartos-ai-engine.postman_collection.json`

Collection variables:

- `baseUrl` (default: `http://127.0.0.1:3002`)
- `authToken` (must match `DASHBOARD_AUTH_TOKEN` from `apps/ai-engine/.env`)
- `role` (`viewer`, `analyst`, or `admin`)
- `campaignId` (auto-populated from generate response)

### PowerShell curl smoke test

```powershell
$base = "http://127.0.0.1:3002"
$token = "cartos-dev-token" # must match DASHBOARD_AUTH_TOKEN

$headers = @{
  "x-cartos-auth-token" = $token
  "x-cartos-role" = "analyst"
  "content-type" = "application/json"
}

# 1) Generate campaign
$genBody = @{
  event = @{
    type = "product.created"
    source = "manual-smoke-test"
    data = @{
      id = "prod_smoke_1"
      title = "CartOS Smart Bundle"
      variants = @(@{ id = "var_1"; sku = "SMOKE-001"; title = "Starter Pack" })
    }
  }
  intent = "launch"
  channels = @("email", "whatsapp", "telegram", "discord")
  segment = "vip-customers"
} | ConvertTo-Json -Depth 8

$generated = Invoke-RestMethod -Method Post -Uri "$base/__cartos/campaigns/generate" -Headers $headers -Body $genBody
$campaignId = $generated.campaign.campaignId
$campaignId

# 2) List campaigns
Invoke-RestMethod -Method Get -Uri "$base/__cartos/campaigns?status=generated" -Headers $headers

# 3) Get one campaign
Invoke-RestMethod -Method Get -Uri "$base/__cartos/campaigns/$campaignId" -Headers $headers

# 4) Refine campaign using feedback
$refineBody = @{
  engagementRate = 0.21
  deliveryRate = 0.97
  notes = "Increase urgency and shorten CTA."
} | ConvertTo-Json -Depth 8

Invoke-RestMethod -Method Post -Uri "$base/__cartos/campaigns/$campaignId/refine" -Headers $headers -Body $refineBody

# 5) Workflow visualization payload
Invoke-RestMethod -Method Get -Uri "$base/__cartos/workflows" -Headers $headers
```
