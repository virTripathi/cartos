# Visual Happy Path Demo Plan

Goal: deliver a working, non-CLI demo that shows business value end-to-end for stakeholders.

## Demo storyline

1. Admin creates a product in the Laravel app.
2. Product creation triggers event processing.
3. AI generates marketing copy via Ollama and dispatches to channels.
4. MCP server is used from a general-purpose MCP client with full auth/authz.

## Sequential execution plan

Implement in this order:

1. `docs/DEMO_STEP_1_PRODUCT_EVENT_UI.md`
2. `docs/DEMO_STEP_2_AI_COPY_AND_CHANNEL_DISPATCH.md`
3. `docs/DEMO_STEP_3_CHANNEL_EXPERIENCE_AND_OBSERVABILITY.md`
4. `docs/DEMO_STEP_4_MCP_CLIENT_AUTH_INTEGRATION.md`

Each step includes:

- scope and user-visible outcome
- UX surfaces to build
- technical work by service
- acceptance criteria
- risks and fallback options for demos

## Demo success criteria

- No terminal interaction is required during the live walkthrough.
- Every major action is visible in UI (status, logs, outputs, retries).
- Auth boundaries are visible and enforced for user actions and MCP access.
- The flow is resilient enough for repeated demo runs.
