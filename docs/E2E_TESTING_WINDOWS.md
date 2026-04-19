# CartOS End-to-End Testing (Windows / PowerShell)

Use this after `docs/LOCAL_SETUP_WINDOWS.md`.

## 1) Preconditions

- All services running with `npm run dev`
- Postgres + Redis running
- Admin panel migrated and seeded
- Shared auth settings aligned (`AUTH_ISSUER_URL`, `AUTH_JWT_SECRET`)

## 2) Health gate

Each should return `{"ok": true, ...}`:

- `http://127.0.0.1:9000/__cartos/health`
- `http://127.0.0.1:3001/__cartos/health`
- `http://127.0.0.1:3002/__cartos/health`
- `http://127.0.0.1:3003/__cartos/health`
- `http://127.0.0.1:3004/__cartos/health`
- `http://127.0.0.1:3005/__cartos/health`
- `http://127.0.0.1:3006/__cartos/health`
- `http://127.0.0.1:8000/__cartos/health`

## 3) Auth + identity E2E

### 3.1 Bootstrap admin

```powershell
$bootstrap = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3005/auth/bootstrap-admin" -ContentType "application/json" -Body (@{
  email = "owner@cartos.local"
  password = "Password12345!"
} | ConvertTo-Json -Compress)
$bootstrap
```

### 3.2 Signup + verify + login

```powershell
$signup = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3005/auth/signup" -ContentType "application/json" -Body (@{
  email = "qa.user@cartos.local"
  password = "Password12345!"
  first_name = "QA"
  last_name = "User"
  org_name = "QA Org"
  workspace_name = "QA Workspace"
} | ConvertTo-Json -Compress)

$verifyToken = $signup.verification.token
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3005/auth/email/verify" -ContentType "application/json" -Body (@{
  token = $verifyToken
} | ConvertTo-Json -Compress)

$login = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3005/auth/login" -ContentType "application/json" -Body (@{
  email = "qa.user@cartos.local"
  password = "Password12345!"
  client_id = "cartos-dev"
  client_secret = "cartos-dev-secret"
  audience = "cartos-platform"
  scope = "openid service:ai:* service:commerce:* resources:* tools:*"
  device_name = "qa-powershell"
} | ConvertTo-Json -Compress)

$accessToken = $login.access_token
$refreshToken = $login.refresh_token
```

### 3.3 Introspection + userinfo

```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3005/oauth/introspect" `
  -ContentType "application/json" `
  -Body (@{ token = $accessToken } | ConvertTo-Json -Compress)

Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:3005/oauth/userinfo" -Headers @{
  Authorization = "Bearer $accessToken"
}
```

If `/oauth/userinfo` returns `missing required scope: openid`, mint a fresh token:

```powershell
$login = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3005/auth/login" -ContentType "application/json" -Body (@{
  email = "qa.user@cartos.local"
  password = "Password12345!"
  client_id = "cartos-dev"
  client_secret = "cartos-dev-secret"
  audience = "cartos-platform"
  scope = "openid service:ai:* service:commerce:* resources:* tools:*"
  device_name = "qa-powershell"
} | ConvertTo-Json -Compress)
$accessToken = $login.access_token
```

### 3.4 Refresh token rotation

```powershell
$refresh = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3005/oauth/token" -ContentType "application/json" -Body (@{
  grant_type = "refresh_token"
  client_id = "cartos-dev"
  client_secret = "cartos-dev-secret"
  refresh_token = $refreshToken
  audience = "cartos-platform"
} | ConvertTo-Json -Compress)
$accessToken = $refresh.access_token
$refreshToken = $refresh.refresh_token
```

### 3.5 2FA flow

```powershell
$setup = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3005/auth/2fa/setup" -Headers @{
  Authorization = "Bearer $accessToken"
}
$otp = $setup.secret

Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3005/auth/2fa/enable" -ContentType "application/json" -Headers @{
  Authorization = "Bearer $accessToken"
} -Body (@{ otp = $otp } | ConvertTo-Json -Compress)
```

## 4) Machine OAuth + service authorization

```powershell
$m2m = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3005/oauth/token" -ContentType "application/json" -Body (@{
  grant_type = "client_credentials"
  client_id = "cartos-dev"
  client_secret = "cartos-dev-secret"
  audience = "cartos-platform"
  scope = "resources:* tools:* service:ai:* service:commerce:* resources:analytics:read"
} | ConvertTo-Json -Compress)
$m2mToken = $m2m.access_token

Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:3002/__cartos/campaigns" -Headers @{ Authorization = "Bearer $m2mToken" }
Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:9000/mcp/products/latest?take=5" -Headers @{ Authorization = "Bearer $m2mToken" }
Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:3006/__cartos/analytics" -Headers @{ Authorization = "Bearer $m2mToken" }
```

## 5) Event pipeline E2E

```powershell
$event = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3001/webhooks/commerce" -ContentType "application/json" -Body (@{
  type = "product.created"
  source = "e2e-test"
  eventId = "evt-e2e-001"
  data = @{
    id = "prod_e2e_1"
    title = "E2E Product"
    variants = @(@{
      id = "var_e2e_1"
      productId = "prod_e2e_1"
      title = "Default"
      sku = "E2E-001"
    })
  }
} | ConvertTo-Json -Depth 6 -Compress)
$event

Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:3002/__cartos/campaigns" -Headers @{ Authorization = "Bearer $m2mToken" }
```

## 6) MCP server E2E

```powershell
Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:3006/__cartos/discovery"
Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:3006/__cartos/resources/analytics" -Headers @{
  "x-cartos-api-key" = "<MCP_BOOTSTRAP_API_KEY>"
}
```

## 7) Payments E2E

Without Stripe keys configured, these returning `501` is expected:

```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3004/payment-intents" -ContentType "application/json" -Body '{"amount":1000,"currency":"usd"}'
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3004/checkout-sessions" -ContentType "application/json" -Body '{"priceId":"price_test"}'
```

## 8) Messaging gateway E2E

```powershell
$send = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3003/messages/send" -ContentType "application/json" -Body '{"channel":"email","to":"qa@example.com","body":"E2E test message","metadata":{"source":"e2e"}}'
$send

Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:3003/messages"
Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:3003/messages/dlq"
```

## 9) Admin panel checklist

Login at `http://127.0.0.1:8000/admin` with:

- email: `system@mercury.ai`
- password: `password` (or `SYSTEM_USER_PASSWORD`)

Verify:

- operations center loads
- service health cards load
- campaign/workflow analytics render
- payments/revenue panel loads
- MCP/API usage panel loads
