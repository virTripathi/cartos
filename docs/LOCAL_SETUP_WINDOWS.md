# CartOS Local Setup (Windows / PowerShell)

## 1) Prerequisites

- Node.js 20+ (Node 22 LTS recommended)
- npm 10+
- PostgreSQL on `127.0.0.1:5432`
- Redis on `127.0.0.1:6379`
- PHP 8.3+ and Composer (for `apps/admin-panel`)

Optional:

- Stripe CLI (payments webhook testing)
- Ollama (local LLM responses)

## 2) Install dependencies

Run from repo root:

```powershell
npm install
composer install --working-dir=apps/admin-panel
```

## 3) Create all `.env` files

```powershell
Copy-Item apps\commerce-core\.env.example apps\commerce-core\.env
Copy-Item apps\event-engine\.env.example apps\event-engine\.env
Copy-Item apps\ai-engine\.env.example apps\ai-engine\.env
Copy-Item apps\messaging-gateway\.env.example apps\messaging-gateway\.env
Copy-Item apps\payments\.env.example apps\payments\.env
Copy-Item apps\auth-server\.env.example apps\auth-server\.env
Copy-Item apps\mcp-server\.env.example apps\mcp-server\.env
Copy-Item apps\admin-panel\.env.example apps\admin-panel\.env
```

## 4) Required env alignment

Set these values consistently:

- `apps/auth-server/.env`
  - `AUTH_ISSUER_URL=http://127.0.0.1:3005`
  - `AUTH_JWT_SECRET=<shared-secret>`
- `apps/ai-engine/.env`
  - `AUTH_ISSUER_URL=http://127.0.0.1:3005`
  - `AUTH_JWT_SECRET=<same-shared-secret>`
  - `AI_ENGINE_AUTH_AUDIENCE=cartos-platform`
- `apps/mcp-server/.env`
  - `AUTH_ISSUER_URL=http://127.0.0.1:3005`
  - `AUTH_JWT_SECRET=<same-shared-secret>`
  - `MCP_AUTH_AUDIENCE=cartos-platform`
  - `MCP_BOOTSTRAP_API_KEY=<strong-dev-key>`
- `apps/commerce-core/.env`
  - `AUTH_ISSUER_URL=http://127.0.0.1:3005`
  - `AUTH_JWT_SECRET=<same-shared-secret>`
  - `COMMERCE_CORE_AUTH_AUDIENCE=cartos-platform`
- `apps/admin-panel/.env`
  - `CARTOS_AI_DASHBOARD_TOKEN=<AI_ENGINE DASHBOARD_AUTH_TOKEN>`
  - `CARTOS_MCP_API_KEY=<MCP_BOOTSTRAP_API_KEY>`

Database requirement:

- `apps/commerce-core/.env` needs valid `DATABASE_URL`
- Template default: `postgresql://postgres:postgres@127.0.0.1:5432/cartos?sslmode=disable`

## 5) Initialize database and admin user

From repo root:

```powershell
npm run db:migrate
php apps/admin-panel/artisan key:generate
php apps/admin-panel/artisan migrate
php apps/admin-panel/artisan db:seed
```

Seeded admin login:

- email: `system@mercury.ai`
- password: `password` (or `SYSTEM_USER_PASSWORD` from `apps/admin-panel/.env`)

## 6) Start the full platform

```powershell
npm run dev
```

Optional helper:

- `.\setup.ps1`

## 7) Verify services

- `http://127.0.0.1:9000/__cartos/health`
- `http://127.0.0.1:3001/__cartos/health`
- `http://127.0.0.1:3002/__cartos/health`
- `http://127.0.0.1:3003/__cartos/health`
- `http://127.0.0.1:3004/__cartos/health`
- `http://127.0.0.1:3005/__cartos/health`
- `http://127.0.0.1:3006/__cartos/health`
- `http://127.0.0.1:8000/__cartos/health`
- `http://127.0.0.1:3006/__cartos/discovery`
- Admin UI: `http://127.0.0.1:8000/admin`

## 8) Common issues

- Port conflicts: run `npm run free:dev-ports`
- `commerce-core` boot failure: verify Postgres + `DATABASE_URL`, rerun `npm run db:migrate`
- Admin panel auth/session issues: rerun key + migrations
- MCP auth failures: ensure `CARTOS_MCP_API_KEY` equals `MCP_BOOTSTRAP_API_KEY`
- JWT failures across services: ensure `AUTH_JWT_SECRET` and `AUTH_ISSUER_URL` match across auth/ai/mcp/commerce
