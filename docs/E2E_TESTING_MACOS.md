# CartOS End-to-End Testing (macOS / bash)

Use this after `docs/LOCAL_SETUP_MACOS.md`.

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

```bash
curl -sS -X POST "http://127.0.0.1:3005/auth/bootstrap-admin" \
  -H "content-type: application/json" \
  -d '{"email":"owner@cartos.local","password":"Password12345!"}'
```

### 3.2 Signup + verify + login

```bash
SIGNUP=$(curl -sS -X POST "http://127.0.0.1:3005/auth/signup" \
  -H "content-type: application/json" \
  -d '{"email":"qa.user@cartos.local","password":"Password12345!","first_name":"QA","last_name":"User","org_name":"QA Org","workspace_name":"QA Workspace"}')

VERIFY_TOKEN=$(echo "$SIGNUP" | jq -r '.verification.token')
curl -sS -X POST "http://127.0.0.1:3005/auth/email/verify" \
  -H "content-type: application/json" \
  -d "{\"token\":\"$VERIFY_TOKEN\"}"

LOGIN=$(curl -sS -X POST "http://127.0.0.1:3005/auth/login" \
  -H "content-type: application/json" \
  -d '{"email":"qa.user@cartos.local","password":"Password12345!","client_id":"cartos-dev","client_secret":"cartos-dev-secret","audience":"cartos-platform","scope":"openid service:ai:* service:commerce:* resources:* tools:*","device_name":"qa-bash"}')

ACCESS_TOKEN=$(echo "$LOGIN" | jq -r '.access_token')
REFRESH_TOKEN=$(echo "$LOGIN" | jq -r '.refresh_token')
```

### 3.3 Introspection + userinfo

```bash
curl -sS -X POST "http://127.0.0.1:3005/oauth/introspect" \
  -H "content-type: application/json" \
  -d "{\"token\":\"$ACCESS_TOKEN\"}"

curl -sS "http://127.0.0.1:3005/oauth/userinfo" \
  -H "authorization: Bearer $ACCESS_TOKEN"
```

If `/oauth/userinfo` returns `missing required scope: openid`, mint a fresh token:

```bash
LOGIN=$(curl -sS -X POST "http://127.0.0.1:3005/auth/login" \
  -H "content-type: application/json" \
  -d '{"email":"qa.user@cartos.local","password":"Password12345!","client_id":"cartos-dev","client_secret":"cartos-dev-secret","audience":"cartos-platform","scope":"openid service:ai:* service:commerce:* resources:* tools:*","device_name":"qa-bash"}')
ACCESS_TOKEN=$(echo "$LOGIN" | jq -r '.access_token')
```

### 3.4 Refresh token rotation

```bash
curl -sS -X POST "http://127.0.0.1:3005/oauth/token" \
  -H "content-type: application/json" \
  -d "{\"grant_type\":\"refresh_token\",\"client_id\":\"cartos-dev\",\"client_secret\":\"cartos-dev-secret\",\"refresh_token\":\"$REFRESH_TOKEN\",\"audience\":\"cartos-platform\"}"
```

### 3.5 2FA flow

```bash
SETUP=$(curl -sS -X POST "http://127.0.0.1:3005/auth/2fa/setup" \
  -H "authorization: Bearer $ACCESS_TOKEN")
OTP=$(echo "$SETUP" | jq -r '.secret')

curl -sS -X POST "http://127.0.0.1:3005/auth/2fa/enable" \
  -H "authorization: Bearer $ACCESS_TOKEN" \
  -H "content-type: application/json" \
  -d "{\"otp\":\"$OTP\"}"
```

## 4) Machine OAuth + service authorization

```bash
M2M=$(curl -sS -X POST "http://127.0.0.1:3005/oauth/token" \
  -H "content-type: application/json" \
  -d '{"grant_type":"client_credentials","client_id":"cartos-dev","client_secret":"cartos-dev-secret","audience":"cartos-platform","scope":"resources:* tools:* service:ai:* service:commerce:* resources:analytics:read"}')
M2M_TOKEN=$(echo "$M2M" | jq -r '.access_token')

curl -sS "http://127.0.0.1:3002/__cartos/campaigns" -H "authorization: Bearer $M2M_TOKEN"
curl -sS "http://127.0.0.1:9000/mcp/products/latest?take=5" -H "authorization: Bearer $M2M_TOKEN"
curl -sS "http://127.0.0.1:3006/__cartos/analytics" -H "authorization: Bearer $M2M_TOKEN"
```

## 5) Event pipeline E2E

```bash
EVENT=$(curl -sS -X POST "http://127.0.0.1:3001/webhooks/commerce" \
  -H "content-type: application/json" \
  -d '{"type":"product.created","source":"e2e-test","eventId":"evt-e2e-001","data":{"id":"prod_e2e_1","title":"E2E Product","variants":[{"id":"var_e2e_1","productId":"prod_e2e_1","title":"Default","sku":"E2E-001"}]}}')
echo "$EVENT"

curl -sS "http://127.0.0.1:3002/__cartos/campaigns" \
  -H "authorization: Bearer $M2M_TOKEN"
```

## 6) MCP server E2E

```bash
curl -sS "http://127.0.0.1:3006/__cartos/discovery"
curl -sS "http://127.0.0.1:3006/__cartos/resources/analytics" -H "x-cartos-api-key: <MCP_BOOTSTRAP_API_KEY>"
```

## 7) Payments E2E

Without Stripe keys configured, these returning `501` is expected:

```bash
curl -sS -X POST "http://127.0.0.1:3004/payment-intents" -H "content-type: application/json" -d '{"amount":1000,"currency":"usd"}'
curl -sS -X POST "http://127.0.0.1:3004/checkout-sessions" -H "content-type: application/json" -d '{"priceId":"price_test"}'
```

## 8) Messaging gateway E2E

```bash
SEND=$(curl -sS -X POST "http://127.0.0.1:3003/messages/send" \
  -H "content-type: application/json" \
  -d '{"channel":"email","to":"qa@example.com","body":"E2E test message","metadata":{"source":"e2e"}}')
echo "$SEND"

curl -sS "http://127.0.0.1:3003/messages"
curl -sS "http://127.0.0.1:3003/messages/dlq"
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
