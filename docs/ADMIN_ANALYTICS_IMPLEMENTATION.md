# Admin Panel & Analytics Implementation

This document captures the implemented scope for SCRUM-11 in `apps/admin-panel`.

## Delivered Scope (SCRUM-76 to SCRUM-86)

- **SCRUM-76**: Filament foundation + role-aware panel access + cross-service health visibility.
- **SCRUM-77**: Campaign analytics dashboard over AI campaign records.
- **SCRUM-78**: Workflow monitoring + manual trigger controls + execution history lookup.
- **SCRUM-79**: Revenue analytics rollup from payment transactions.
- **SCRUM-80**: AI generation logs and prompt strategy visibility.
- **SCRUM-81**: AI usage/failure diagnostics (refinement and failed campaign rates).
- **SCRUM-82**: MCP/API usage analytics summary and failure tracking.
- **SCRUM-83**: Billing UI with transaction listing and refund action.
- **SCRUM-84**: Campaign ROI aggregation (campaign-linked revenue ranking).
- **SCRUM-85**: A/B testing registry with variant capture and lifecycle state.
- **SCRUM-86**: Alert thresholds + anomaly evaluation + critical digest dispatch.

## Key Files

- `apps/admin-panel/app/Filament/Pages/Scrum11OperationsCenter.php`
- `apps/admin-panel/resources/views/filament/pages/scrum11-operations-center.blade.php`
- `apps/admin-panel/app/Support/CartosApiClient.php`
- `apps/admin-panel/config/cartos.php`
- `apps/admin-panel/database/migrations/2026_04_19_000001_add_role_to_users_table.php`
- `apps/admin-panel/database/migrations/2026_04_19_000002_create_ab_tests_table.php`
- `apps/admin-panel/database/migrations/2026_04_19_000003_create_alert_rules_table.php`

## Environment Variables

Set in `apps/admin-panel/.env`:

```env
CARTOS_EVENT_ENGINE_URL=http://127.0.0.1:3001
CARTOS_AI_ENGINE_URL=http://127.0.0.1:3002
CARTOS_PAYMENTS_URL=http://127.0.0.1:3004
CARTOS_AUTH_URL=http://127.0.0.1:3005
CARTOS_MCP_URL=http://127.0.0.1:3006
CARTOS_AI_DASHBOARD_TOKEN=cartos-dev-token
CARTOS_MCP_API_KEY=<mcp bootstrap or read-capable key>
```

## Notes

- Values are aggregated from currently available service endpoints and in-memory stores.
- Monetary values are shown in minor currency units because payments service stores raw integer amounts.
- Critical alert digest currently logs structured payloads via Laravel log channel and raises in-panel success notifications.
