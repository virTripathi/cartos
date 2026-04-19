# Environment Variables Across All Apps (Local + Production)

This document lists exact env variable names used across CartOS applications and explains how to source them locally and in production.

Exclusions requested:

- Redis-related vars (excluded from this doc)
- MySQL/Postgres/DB vars (excluded from this doc)
- Stripe vars (excluded from this doc)

---

## How to manage envs

### Local

- Keep a root `.env` with shared and app-prefixed keys.
- Use `npm run env:sync` to fan out values into each `apps/*/.env`.
- App-prefixed keys override global keys to avoid conflicts.

Prefix format used by sync script:

- `AUTH_SERVER__<KEY>`
- `AI_ENGINE__<KEY>`
- `EVENT_ENGINE__<KEY>`
- `MESSAGING_GATEWAY__<KEY>`
- `PAYMENTS__<KEY>`
- `MCP_SERVER__<KEY>`
- `COMMERCE_CORE__<KEY>`
- `ADMIN_PANEL__<KEY>`

Example:

- `AI_ENGINE__PORT=3002`
- `MCP_SERVER__PORT` does not apply (uses `MCP_HEALTH_PORT`)
- global `AUTH_JWT_SECRET=...` shared by multiple apps

### Production

- Store secrets in your secret manager (AWS Secrets Manager / GCP Secret Manager / Vault / Doppler / 1Password Connect).
- Inject non-secret config via deployment platform env config (Kubernetes, ECS, Render, Fly, Railway, etc).
- Keep one source of truth per environment (`dev`, `staging`, `prod`).
- Rotate high-risk credentials regularly (`AUTH_JWT_SECRET`, API tokens, webhook secrets, SMTP/auth tokens).

---

## Shared Cross-Service Security Variables

Use identical values wherever applicable:

- `AUTH_ISSUER_URL`
- `AUTH_JWT_SECRET`

Related per-service audience settings:

- `AI_ENGINE_AUTH_AUDIENCE`
- `COMMERCE_CORE_AUTH_AUDIENCE`
- `MCP_AUTH_AUDIENCE`

Production acquisition:

- `AUTH_JWT_SECRET`: generated high-entropy secret from secret manager.
- `AUTH_ISSUER_URL`: public URL of your auth service.
- `*_AUTH_AUDIENCE`: stable logical audience string aligned with token issuance policy.

---

## App-by-App Variable Names

Each section lists exact env names for that app (excluding Redis/DB/Stripe families per request).

## `apps/auth-server`

- `NODE_ENV`
- `PORT`
- `AUTH_ISSUER_URL`
- `AUTH_JWT_SECRET`
- `AUTH_ACCESS_TOKEN_TTL_SEC`
- `AUTH_REFRESH_TOKEN_TTL_SEC`
- `AUTH_EMAIL_TOKEN_TTL_SEC`
- `AUTH_PASSWORD_RESET_TTL_SEC`
- `OAUTH_CLIENTS_JSON`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_REDIRECT_URI`
- `AUTH_ALLOW_BOOTSTRAP_ADMIN`

Local:

- Set basic values in root `.env`, then sync.
- For `OAUTH_CLIENTS_JSON`, keep JSON compact and valid.

Production:

- `AUTH_JWT_SECRET`, OAuth client secrets, and federation values from secret manager.
- TTL values and issuer URL from deployment config.

## `apps/ai-engine`

- `NODE_ENV`
- `PORT`
- `AUTH_ISSUER_URL`
- `AUTH_JWT_SECRET`
- `AI_ENGINE_AUTH_AUDIENCE`
- `DASHBOARD_AUTH_TOKEN`
- `OLLAMA_BASE_URL`
- `OLLAMA_MODEL`
- `HF_API_TOKEN`
- `HF_MODEL`
- `AI_PROVIDER`
- `AI_TIMEOUT_MS`
- `AI_CIRCUIT_MAX_FAILURES`
- `AI_CIRCUIT_COOLDOWN_MS`
- `COMMERCE_CORE_BASE_URL`
- `AI_CONTEXT_CACHE_TTL_MS`
- `PROMPT_VERSION_STRATEGY`
- `PROMPT_VERSION_MESSAGE`
- `PROMPT_VERSION_REFINEMENT`
- `PROMPT_TEMPLATE_STRATEGY`
- `PROMPT_TEMPLATE_MESSAGE`
- `PROMPT_TEMPLATE_REFINEMENT`

Local:

- Keep `AI_PROVIDER=auto` for flexible dev fallback.
- Set model/provider tokens only if using hosted models.

Production:

- `HF_API_TOKEN` and dashboard token in secret manager.
- Timeout/circuit settings tuned from load testing.

## `apps/event-engine`

- `NODE_ENV`
- `PORT`
- `AI_ENGINE_URL`
- `EVENT_DEDUPE_WINDOW_SECONDS`
- `CART_EVENTS_QUEUE_ATTEMPTS`
- `CART_EVENTS_QUEUE_BACKOFF_MS`
- `WORKFLOW_HISTORY_TTL_SECONDS`
- `WORKFLOW_HISTORY_MAX_ITEMS`
- `EVENT_ROUTING_RULES_JSON`
- `EVENT_HTTP_CONSUMERS_JSON`
- `EVENT_WORKFLOWS_JSON`

Local:

- Keep JSON-based routing/workflow vars empty unless testing advanced orchestration.

Production:

- Route/workflow JSON stored as managed config values with change control.

## `apps/messaging-gateway`

- `NODE_ENV`
- `PORT`
- `DASHBOARD_AUTH_TOKEN`
- `MESSAGING_ENABLED_CHANNELS`
- `MESSAGING_QUEUE_ATTEMPTS`
- `MESSAGING_QUEUE_BACKOFF_MS`
- `WHATSAPP_API_URL`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_APP_SECRET`
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_WEBHOOK_SECRET`
- `EMAIL_PROVIDER`
- `EMAIL_FROM`
- `EMAIL_SMTP_ENDPOINT`
- `EMAIL_SES_ENDPOINT`
- `SENDGRID_API_KEY`
- `EMAIL_WEBHOOK_SECRET`
- `DISCORD_WEBHOOK_URL`
- `DISCORD_WEBHOOK_SECRET`
- `WORKFLOW_INGEST_URL`
- `WORKFLOW_INGEST_TOKEN`
- `STRICT_WEBHOOK_SECURITY`

Local:

- Keep provider creds empty for stub/demo behavior.
- Use selective channel enablement with `MESSAGING_ENABLED_CHANNELS`.

Production:

- All channel tokens/secrets from secret manager.
- Ingest URL/token and webhook verification values managed per environment.

## `apps/payments`

- `NODE_ENV`
- `PORT`
- `USAGE_BILLING_RULES_JSON`

Local:

- Keep billing rules JSON minimal (`{}` or small map).

Production:

- Billing rules JSON managed in config repo/secret store with versioning.

## `apps/mcp-server`

- `MCP_HEALTH_PORT`
- `MCP_BOOTSTRAP_API_KEY`
- `MCP_DEFAULT_RPM`
- `MCP_BOOTSTRAP_RPM`
- `MCP_OAUTH_RPM`
- `COMMERCE_CORE_URL`
- `EVENT_ENGINE_URL`
- `AI_ENGINE_URL`
- `AI_ENGINE_DASHBOARD_TOKEN`
- `COMMERCE_MCP_API_TOKEN`
- `MCP_API_TOKEN`
- `AUTH_ISSUER_URL`
- `AUTH_JWT_SECRET`
- `MCP_AUTH_AUDIENCE`

Local:

- Set `MCP_BOOTSTRAP_API_KEY` and `AUTH_*` first.
- Set `COMMERCE_MCP_API_TOKEN` only if commerce MCP endpoint is protected.

Production:

- Bootstrap/admin keys and JWT secret in secret manager.
- RPM limits tuned by traffic/security policy.

## `apps/commerce-core`

- `NODE_ENV`
- `STORE_CORS`
- `ADMIN_CORS`
- `AUTH_CORS`
- `JWT_SECRET`
- `COOKIE_SECRET`
- `EVENT_ENGINE_URL`
- `CARTOS_MARKETING_WORKER`
- `CARTOS_OUTBOUND_CHANNELS`
- `CARTOS_OUTBOUND_RPM`
- `OLLAMA_HOST`
- `OLLAMA_MODEL`
- `CARTOS_SKIP_OLLAMA`
- `STORE_PUBLIC_URL`
- `SMTP_URL`
- `SMTP_FROM`
- `CARTOS_EMAIL_TO`
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`
- `DISCORD_WEBHOOK_URL`
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_WHATSAPP_FROM`
- `TWILIO_WHATSAPP_TO`
- `MCP_API_TOKEN`
- `MCP_RATE_LIMIT_RPM`
- `AUTH_ISSUER_URL`
- `AUTH_JWT_SECRET`
- `COMMERCE_CORE_AUTH_AUDIENCE`

Local:

- Keep outbound provider tokens empty if using stub behavior.
- Ensure JWT/auth values align with auth-server.

Production:

- Channel/provider credentials from secret manager.
- CORS and public URL from deployment edge/domain config.

## `apps/admin-panel`

- `APP_NAME`
- `APP_ENV`
- `APP_KEY`
- `APP_DEBUG`
- `APP_URL`
- `APP_LOCALE`
- `APP_FALLBACK_LOCALE`
- `APP_FAKER_LOCALE`
- `APP_MAINTENANCE_DRIVER`
- `APP_MAINTENANCE_STORE`
- `BCRYPT_ROUNDS`
- `LOG_CHANNEL`
- `LOG_STACK`
- `LOG_DEPRECATIONS_CHANNEL`
- `LOG_LEVEL`
- `SESSION_DRIVER`
- `SESSION_LIFETIME`
- `SESSION_ENCRYPT`
- `SESSION_PATH`
- `SESSION_DOMAIN`
- `BROADCAST_CONNECTION`
- `FILESYSTEM_DISK`
- `QUEUE_CONNECTION`
- `CACHE_STORE`
- `MEMCACHED_HOST`
- `MAIL_MAILER`
- `MAIL_SCHEME`
- `MAIL_HOST`
- `MAIL_PORT`
- `MAIL_USERNAME`
- `MAIL_PASSWORD`
- `MAIL_FROM_ADDRESS`
- `MAIL_FROM_NAME`
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_DEFAULT_REGION`
- `AWS_BUCKET`
- `AWS_USE_PATH_STYLE_ENDPOINT`
- `VITE_APP_NAME`
- `SYSTEM_USER_PASSWORD`
- `CARTOS_COMMERCE_CORE_URL`
- `CARTOS_EVENT_ENGINE_URL`
- `CARTOS_AI_ENGINE_URL`
- `CARTOS_PAYMENTS_URL`
- `CARTOS_MESSAGING_URL`
- `CARTOS_AUTH_URL`
- `CARTOS_MCP_URL`
- `CARTOS_AI_DASHBOARD_TOKEN`
- `CARTOS_MCP_API_KEY`

Local:

- `APP_KEY` generated with artisan.
- `SYSTEM_USER_PASSWORD` and `CARTOS_*` values set for demo/operator UI.

Production:

- Laravel secrets/tokens from secret manager.
- Upstream `CARTOS_*` URLs from service discovery/gateway routes.

---

## Root `.env` sync automation

Use:

```bash
npm run env:sync
```

This command reads root `.env` and writes resolved values into each app `.env` using:

1. app-prefixed key (`APP_PREFIX__KEY`)
2. fallback global key (`KEY`)
3. existing app `.env` value
4. `.env.example` default

Dry run:

```bash
npm run env:sync -- --dry-run
```

This avoids accidental overwrites and solves cross-app key conflicts (`PORT`, `NODE_ENV`, `DASHBOARD_AUTH_TOKEN`, etc.).
