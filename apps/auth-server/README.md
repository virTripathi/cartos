# Auth Server (`auth-server`)

Identity and OAuth2 service for CartOS SCRUM-12.

## Implemented surfaces

- OAuth2 endpoints
  - `POST /oauth/token` (`client_credentials`, `password`, `refresh_token`)
  - `POST /oauth/revoke`
  - `POST /oauth/introspect`
  - `GET /.well-known/oauth-authorization-server`
  - `GET /.well-known/openid-configuration`
  - `GET /oauth/userinfo`
- User lifecycle
  - `POST /auth/signup`
  - `POST /auth/login`
  - `POST /auth/password/forgot`
  - `POST /auth/password/reset`
  - `POST /auth/email/verify`
  - `POST /auth/email/resend`
- Security controls
  - `POST /auth/2fa/setup`
  - `POST /auth/2fa/enable`
  - `POST /auth/2fa/disable`
  - `POST /auth/2fa/backup-codes`
  - `GET /auth/sessions`
  - `DELETE /auth/sessions/:sessionId`
  - `DELETE /auth/sessions`
- Tenant and federation readiness
  - `POST /auth/orgs`
  - `GET /auth/google/url`
  - `POST /auth/google/callback` (mock callback scaffold)

## Run locally

1. Copy `.env.example` to `.env`.
2. From repo root:

```bash
npm run dev --workspace=@cartos/auth-server
```

Default dev OAuth client when `OAUTH_CLIENTS_JSON` is unset:

- `client_id=cartos-dev`
- `client_secret=cartos-dev-secret`
- includes OIDC scopes: `openid profile email`
