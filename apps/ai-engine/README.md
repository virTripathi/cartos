# AI Engine (`ai-engine`)

Node/Express AI service for SCRUM-7 with provider abstraction, prompt versioning, strict schema validation, context enrichment, campaign refinement, and dashboard-ready APIs.

## Scope implemented

- Multi-backend model routing (`ollama` + Hugging Face) with retry fallback and circuit breaker
- Prompt management via versioned templates (`strategy`, `message`, `refinement`) and env-based overrides
- Schema-enforced strategy/message JSON output with repair attempt
- Context builder (`events + recent campaign history + segment hints`)
- Personalization by segment/tone
- Campaign refinement loop with version history
- Dashboard APIs for campaign list/view/filter and workflow visualization payload
- RBAC guard for dashboard APIs (`viewer`, `analyst`, `admin`)

## Key endpoints

- `POST /internal/process`
  - Ingestion path used by event workflows
  - Body: `{ event, intent?, channels?, segment? }`
- `POST /__cartos/campaigns/generate` (`analyst+`)
- `GET /__cartos/campaigns` (`viewer+`)
- `GET /__cartos/campaigns/:campaignId` (`viewer+`)
- `POST /__cartos/campaigns/:campaignId/refine` (`analyst+`)
- `GET /__cartos/workflows` (`viewer+`)
- `GET /__cartos/dashboard` (`viewer+`)
- `GET /__cartos/health`

`/__cartos/*` routes require headers:

- `x-cartos-auth-token: <DASHBOARD_AUTH_TOKEN>`
- `x-cartos-role: viewer|analyst|admin`

## Run locally

1. Copy `.env.example` to `.env`.
2. Optional: start Ollama locally and pull a model (example: `llama3.2`).
3. From repo root:

```bash
npm run dev --workspace=@cartos/ai-engine
```

If model providers are unavailable, fallback templates keep workflows running.
