# Implementation (Identity & OAuth2 Server)

This document maps SCRUM-12 stories to the implemented code in this repository.

## Story coverage

### SCRUM-87 - OAuth2/OIDC server foundation

- OAuth2 metadata and token endpoints implemented in `apps/auth-server/src/main.ts`:
  - `GET /.well-known/oauth-authorization-server`
  - `GET /.well-known/openid-configuration`
  - `POST /oauth/token`
  - `POST /oauth/revoke`
  - `POST /oauth/introspect`
  - `GET /oauth/userinfo`

### SCRUM-88 - JWT validation middleware across services

- Shared JWT helper functions implemented in `packages/utils/src/index.ts`:
  - `verifySignedJwt()`
  - `parseBearerToken()`
  - `extractScopesFromClaims()`
  - `hasScope()`
- Service integration:
  - `apps/ai-engine/src/main.ts`
  - `apps/mcp-server/src/main.ts`
  - `apps/commerce-core/src/api/mcp/products/latest/route.ts`

### SCRUM-89 - RBAC (roles, permissions, scopes)

- Role-to-scope mapping and role checks implemented in `apps/auth-server/src/main.ts`.
- Scope enforcement added in all three integrated services.

### SCRUM-90 - OAuth client credentials for MCP clients

- `client_credentials` grant implemented in `apps/auth-server/src/main.ts`.
- MCP server now accepts OAuth bearer JWT in `apps/mcp-server/src/main.ts` (while retaining API key support).

### SCRUM-91 - User auth flows (signup/login/password reset)

- Endpoints implemented in `apps/auth-server/src/main.ts`:
  - `POST /auth/signup`
  - `POST /auth/login`
  - `POST /auth/password/forgot`
  - `POST /auth/password/reset`

### SCRUM-92 - Refresh tokens and session lifecycle

- `refresh_token` grant implemented in `POST /oauth/token`.
- Refresh token rotation and session records implemented in:
  - `apps/auth-server/src/identity/store.ts`
  - `apps/auth-server/src/oauth/tokens.ts`

### SCRUM-93 - Multi-tenant org/workspace model

- Org/workspace user context implemented in `apps/auth-server/src/identity/store.ts`.
- Tenant claims (`org_id`, `workspace_id`) are included in JWTs.
- Org and workspace creation endpoint: `POST /auth/orgs`.

### SCRUM-94 - Email verification and account activation

- Verification token issuance and consume flow implemented:
  - `POST /auth/email/resend`
  - `POST /auth/email/verify`
- Signup now issues verification token in response payload for dev flow.

### SCRUM-95 - 2FA/OTP support

- 2FA scaffold endpoints implemented:
  - `POST /auth/2fa/setup`
  - `POST /auth/2fa/enable`
  - `POST /auth/2fa/disable`
  - `POST /auth/2fa/backup-codes`

### SCRUM-96 - Token revocation and device/session tracking

- Session listing and revocation implemented:
  - `GET /auth/sessions`
  - `DELETE /auth/sessions/:sessionId`
  - `DELETE /auth/sessions`
- OAuth revocation endpoint implemented: `POST /oauth/revoke`.

### SCRUM-97 - Google OAuth + SSO readiness

- Readiness endpoints implemented:
  - `GET /auth/google/url`
  - `POST /auth/google/callback` (mock callback contract)

## Notes

- This implementation uses signed JWTs (HS256) and in-memory state for identity/session storage in `auth-server`.
- Production hardening should replace in-memory stores with persistent storage and real provider integrations.
