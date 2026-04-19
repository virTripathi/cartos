# MCP Server (`mcp-server`)

Production-oriented MCP server exposing tools, resources, subscriptions, auth, throttling, analytics, and HTTP discovery.

## Implemented SCRUM-9 surface

### MCP tools

- `triggerWorkflow`
- `fetchCampaigns`
- `queryEvents`
- `createApiKey`
- `rotateApiKey`
- `revokeApiKey`

### MCP resources

- `cartos://campaigns/latest{?q,status,segment,take}`
- `cartos://products/latest{?take}`
- `cartos://analytics/usage{?limit}`
- `cartos://events/recent{?type,limit}`

### MCP subscriptions

- `resources/subscribe`
- `resources/unsubscribe`
- `notifications/resources/updated`

### Security and reliability

- API key authentication via request `_meta.cartosApiKey`
- Scope checks (`tools:*`, `resources:*`, fine-grained scopes)
- Per-client RPM throttling (Redis-backed when `REDIS_URL` is configured, in-memory fallback otherwise)
- Usage tracking for tools/resources/subscriptions

### HTTP companion endpoints

- `GET /__cartos/health`
- `GET /__cartos/discovery`
- `GET /__cartos/stream` (SSE updates; header `x-cartos-api-key`)
- `GET /__cartos/analytics` (header `x-cartos-api-key`)
- `GET /__cartos/resources/:name` where `:name` in `campaigns|products|analytics|events`
- `POST /__cartos/keys` (admin key required)

## Run locally

From repo root:

```bash
npm run dev --workspace=@cartos/mcp-server
```

The MCP server uses stdio transport for MCP clients and a sidecar HTTP server on `MCP_HEALTH_PORT` (default `3006`).

## Required auth bootstrap

Set a bootstrap key to access tools/resources/admin flows:

```bash
MCP_BOOTSTRAP_API_KEY=replace-with-strong-secret
```

Use it in MCP requests as `_meta.cartosApiKey` and in HTTP requests as `x-cartos-api-key`.
