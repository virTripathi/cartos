# Connect CartOS MCP Server to Any General MCP Client

This guide explains how to connect `apps/mcp-server` with a general-purpose MCP client, authenticate correctly, and access tools/resources with authorization checks.

It includes:

- client-agnostic connection patterns
- API key and OAuth bearer authentication flows
- validation checklist
- complete tool catalog with what each tool does

---

## 1) What CartOS MCP Server exposes

The server provides:

- MCP over `stdio` transport (for MCP-native clients)
- HTTP companion endpoints (discovery, analytics, resource reads, key management)
- Scope-based authorization
- API key and OAuth bearer authentication

Default companion HTTP base URL:

- `http://127.0.0.1:3006`

---

## 2) Prerequisites

Before connecting any client, ensure:

1. `@cartos/mcp-server` is running.
2. `MCP_BOOTSTRAP_API_KEY` is configured in `apps/mcp-server/.env`.
3. Auth env alignment is correct for bearer mode:
   - `AUTH_ISSUER_URL`
   - `AUTH_JWT_SECRET`
   - `MCP_AUTH_AUDIENCE`
4. Upstream services for richer resources are running:
   - `ai-engine` for campaigns
   - `commerce-core` for products

Environment setup reference:

- `docs/ENV_SETUP_LOCAL_PROD_ALL_APPS.md` (local/prod sourcing and exact env names across all apps)

Quick health checks:

- `GET /__cartos/health`
- `GET /__cartos/discovery`

---

## 3) Authentication modes

### A) API key mode

Use:

- MCP meta field: `_meta.cartosApiKey`
- HTTP header: `x-cartos-api-key`

Best for:

- bootstrapping
- service accounts
- predictable demo flows

### B) OAuth bearer JWT mode

Use:

- MCP meta/header: `authorization: Bearer <token>`

Token must match:

- issuer = `AUTH_ISSUER_URL`
- audience = `MCP_AUTH_AUDIENCE`
- token_use = `access`
- required scopes for operation

How to achieve bearer envs locally and in production:

- Local: define `AUTH_ISSUER_URL`, `AUTH_JWT_SECRET`, `MCP_AUTH_AUDIENCE` in root `.env`, then run `npm run env:sync`.
- Production: inject same names via secret manager / deployment env configuration; ensure auth-server and mcp-server share `AUTH_JWT_SECRET`, and issuer/audience values are aligned.

Best for:

- user/session-based access
- central auth policy and expiration

---

## 4) Scope model (critical)

Authorization is enforced per operation.

Common scopes:

- `resources:*` for reading MCP resources
- `resources:analytics:read` for analytics endpoint
- `tools:workflows:trigger` for workflow trigger tool
- `tools:campaigns:read` for campaigns tool
- `tools:events:read` for events tool
- `admin:*` for key management tools/endpoints
- `tools:*` wildcard for all tools
- `*` full access

If scope is missing, you will get a forbidden response with explicit scope message.

---

## 5) Connect from a general MCP client

General approach:

1. Register the CartOS MCP server in your client using `stdio` command launch.
2. Provide required environment variables (at minimum `MCP_BOOTSTRAP_API_KEY`).
3. Restart/reload the client.
4. List tools/resources in client UI.
5. Run a read operation first, then a write/action tool.

### Example config pattern (adapt to your client format)

```json
{
  "mcpServers": {
    "cartos": {
      "command": "node",
      "args": ["apps/mcp-server/dist/main.js"],
      "env": {
        "MCP_BOOTSTRAP_API_KEY": "<your-api-key>",
        "MCP_HEALTH_PORT": "3006",
        "AUTH_ISSUER_URL": "http://127.0.0.1:3005",
        "AUTH_JWT_SECRET": "<shared-secret>",
        "MCP_AUTH_AUDIENCE": "cartos-platform"
      }
    }
  }
}
```

If your client launches TypeScript directly in dev, use your workspace run command instead of `dist/main.js`.

---

## 6) HTTP companion validation (recommended)

Use these checks to confirm auth and scope behavior outside MCP UI:

1. Discovery (no auth): `GET /__cartos/discovery`
2. Resources via API key: `GET /__cartos/resources/analytics`
3. Analytics via API key: `GET /__cartos/analytics`
4. Resources via bearer: `GET /__cartos/resources/events`
5. Admin key creation via bearer with `admin:*`: `POST /__cartos/keys`

Expected:

- success for correctly scoped credentials
- explicit unauthorized/forbidden errors for bad credentials/scope

---

## 7) Complete MCP tool catalog

All tools currently exposed by CartOS MCP server:

### 1) `triggerWorkflow`

- **Purpose:** Triggers Event Engine workflow using a cart event payload.
- **Required scope:** `tools:workflows:trigger` (or wildcard).
- **Input:**
  - `event.type`: `product.created` or `variant.created`
  - `event.source`: source identifier
  - `event.eventId` (optional)
  - `event.idempotencyKey` (optional)
  - `event.data`: object payload
- **Behavior:** Calls `event-engine /webhooks/commerce`, stores recent event for querying/resource updates.
- **Typical use:** kick off campaign generation flow from external clients.

### 2) `fetchCampaigns`

- **Purpose:** Reads campaign records from AI engine with optional filters.
- **Required scope:** `tools:campaigns:read` (or wildcard).
- **Input (optional):**
  - `q`
  - `status` (`generated|fallback|failed`)
  - `segment`
  - `take` (1-100)
- **Behavior:** Proxies filtered campaign fetch from AI engine.
- **Typical use:** monitoring generated campaign content from MCP clients.

### 3) `queryEvents`

- **Purpose:** Returns recent workflow events triggered via MCP interactions.
- **Required scope:** `tools:events:read` (or wildcard).
- **Input (optional):**
  - `type` (`product.created|variant.created`)
  - `limit` (1-200)
- **Behavior:** Reads in-memory event history maintained by MCP server.
- **Typical use:** traceability for prior MCP-triggered workflow activity.

### 4) `createApiKey`

- **Purpose:** Creates a new MCP API key with scopes and rate limit.
- **Required scope:** `admin:*`.
- **Input:**
  - `name` (optional)
  - `scopes` (required, array)
  - `expiresAt` (optional)
  - `rateLimitRpm` (optional, 10-6000)
- **Behavior:** Creates key record and returns plaintext key once.
- **Typical use:** provision scoped keys for external clients/teams.

### 5) `rotateApiKey`

- **Purpose:** Rotates an existing MCP API key.
- **Required scope:** `admin:*`.
- **Input:** `keyId`
- **Behavior:** Generates new key, revokes prior key.
- **Typical use:** credential rotation policies.

### 6) `revokeApiKey`

- **Purpose:** Revokes an API key.
- **Required scope:** `admin:*`.
- **Input:** `keyId`
- **Behavior:** Marks key revoked; future auth fails for that key.
- **Typical use:** decommission compromised/obsolete credentials.

---

## 8) MCP resources available

- `cartos://campaigns/latest{?q,status,segment,take}`
- `cartos://products/latest{?take}`
- `cartos://analytics/usage{?limit}`
- `cartos://events/recent{?type,limit}`

Resource reads require `resources:*` (analytics endpoint may additionally require `resources:analytics:read` depending operation path).

---

## 9) Troubleshooting quick map

- **`unauthorized: missing or invalid API key or bearer token`**
  - credential missing/incorrect
  - wrong header/meta field
- **`unauthorized: invalid bearer token (...)`**
  - issuer/audience/secret mismatch
  - expired or malformed token
- **`forbidden: missing scope "<scope>"`**
  - token/key lacks required scope
- **`rate limited`**
  - exceeded per-client RPM
  - increase configured limit or retry after reset

---

## 10) Recommended first successful demo sequence

1. Run discovery (no auth requirement on endpoint).
2. Read one resource with API key (`analytics`).
3. Run one read tool (`fetchCampaigns`) with proper scope.
4. Run one action tool (`triggerWorkflow`) with proper scope.
5. Show denied response by intentionally removing required scope.
6. Create a scoped key via `admin:*` and repeat read checks.

This sequence demonstrates connectivity, authentication, authorization, and operational usefulness in a single walkthrough.
