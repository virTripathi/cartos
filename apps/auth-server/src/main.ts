import express, { type NextFunction, type Request, type Response } from 'express'
import {
  extractScopesFromClaims,
  hasScope,
  parseBearerToken,
  verifySignedJwt,
  type AuthJwtClaims,
} from '@cartos/utils'
import { hashPassword, randomCode, randomId, verifyPassword } from './identity/crypto'
import { IdentityStore, type UserRole } from './identity/store'
import { authenticateOAuthClient, parseClientsFromEnv, pickGrantedScopes } from './oauth/clientCredentials'
import { issueAccessToken, issueRefreshToken } from './oauth/tokens'

const app = express()
app.use(express.urlencoded({ extended: false }))
app.use(express.json({ limit: '1mb' }))

const clients = parseClientsFromEnv()
const store = new IdentityStore()

const healthPayload = { ok: true as const, service: '@cartos/auth-server' }
const port = Number(process.env.PORT ?? 3005)
const issuer = normalizeIssuer(process.env.AUTH_ISSUER_URL ?? `http://127.0.0.1:${port}`)
const jwtSecret = process.env.AUTH_JWT_SECRET ?? 'cartos-dev-jwt-secret-change-me'
const accessTokenTtlSec = parseIntEnv(process.env.AUTH_ACCESS_TOKEN_TTL_SEC, 3600)
const refreshTokenTtlSec = parseIntEnv(process.env.AUTH_REFRESH_TOKEN_TTL_SEC, 604800)
const emailTokenTtlSec = parseIntEnv(process.env.AUTH_EMAIL_TOKEN_TTL_SEC, 86400)
const passwordResetTtlSec = parseIntEnv(process.env.AUTH_PASSWORD_RESET_TTL_SEC, 3600)

app.get('/health', (_req, res) => res.json(healthPayload))
app.get('/__cartos/health', (_req, res) => res.json(healthPayload))

app.get('/.well-known/oauth-authorization-server', (_req, res) => {
  res.json({
    issuer,
    token_endpoint: `${issuer}/oauth/token`,
    revocation_endpoint: `${issuer}/oauth/revoke`,
    introspection_endpoint: `${issuer}/oauth/introspect`,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    userinfo_endpoint: `${issuer}/oauth/userinfo`,
    grant_types_supported: ['client_credentials', 'password', 'refresh_token'],
    token_endpoint_auth_methods_supported: ['client_secret_post'],
    scopes_supported: uniqueScopes(clients),
  })
})

app.get('/.well-known/openid-configuration', (_req, res) => {
  res.json({
    issuer,
    token_endpoint: `${issuer}/oauth/token`,
    revocation_endpoint: `${issuer}/oauth/revoke`,
    userinfo_endpoint: `${issuer}/oauth/userinfo`,
    response_types_supported: ['token'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['HS256'],
    scopes_supported: ['openid', 'profile', 'email', ...uniqueScopes(clients)],
    grant_types_supported: ['client_credentials', 'password', 'refresh_token'],
  })
})

app.get('/oauth/authorize', (_req, res) => {
  res.status(501).json({
    message: 'authorization code flow is not enabled yet; use password/client_credentials grant for now',
  })
})

app.post('/oauth/token', async (req, res, next) => {
  await wrapAsync(next, async () => {
    const body = req.body as Record<string, string | undefined>
    const grantType = body.grant_type
    const clientId = String(body.client_id ?? '')
    const clientSecret = String(body.client_secret ?? '')
    const audience = sanitizeAudience(body.audience)

    if (!grantType || !clientId || !clientSecret) {
      res.status(400).json({ error: 'invalid_request' })
      return
    }

    const client = authenticateOAuthClient({ clients, clientId, clientSecret })
    if (!client) {
      res.status(401).json({ error: 'invalid_client' })
      return
    }

    if (!client.audiences.includes(audience) && !client.audiences.includes('cartos-platform')) {
      res.status(400).json({ error: 'invalid_target', error_description: 'audience is not allowed for this client' })
      return
    }

    if (grantType === 'client_credentials') {
      if (!client.grants.includes('client_credentials')) {
        res.status(400).json({ error: 'unauthorized_client' })
        return
      }
      const scopes = pickGrantedScopes(client, body.scope)
      if (scopes.length === 0) {
        res.status(400).json({ error: 'invalid_scope' })
        return
      }
      const access = issueAccessToken(
        { issuer, jwtSecret, accessTokenTtlSec, refreshTokenTtlSec },
        { audience, scopes, client },
      )
      res.json({
        access_token: access.token,
        token_type: 'Bearer',
        expires_in: accessTokenTtlSec,
        scope: scopes.join(' '),
      })
      return
    }

    if (grantType === 'password') {
      if (!client.grants.includes('password')) {
        res.status(400).json({ error: 'unauthorized_client' })
        return
      }

      const email = String(body.username ?? '').trim().toLowerCase()
      const password = String(body.password ?? '')
      if (!email || !password) {
        res.status(400).json({ error: 'invalid_request' })
        return
      }

      const user = store.findUserByEmail(email)
      if (!user) {
        res.status(400).json({ error: 'invalid_grant' })
        return
      }

      const ok = await verifyPassword(password, user.passwordHash)
      if (!ok) {
        res.status(400).json({ error: 'invalid_grant' })
        return
      }

      if (!user.emailVerified) {
        res.status(403).json({ error: 'email_not_verified' })
        return
      }

      if (user.twoFactorEnabled) {
        const otp = String(body.otp ?? '').trim()
        if (!otp) {
          res.status(403).json({ error: 'mfa_required' })
          return
        }
        if (!verifyOtp(user.twoFactorSecret, otp) && !store.consumeBackupCode(user.id, otp)) {
          res.status(403).json({ error: 'invalid_otp' })
          return
        }
      }

      const scopes = pickGrantedScopes(client, body.scope)
      const session = store.createSession({
        userId: user.id,
        clientId: client.clientId,
        deviceName: String(body.device_name ?? 'unknown device'),
        ipAddress: clientIp(req),
        userAgent: req.get('user-agent') ?? 'unknown',
      })

      const access = issueAccessToken(
        { issuer, jwtSecret, accessTokenTtlSec, refreshTokenTtlSec },
        { audience, scopes, client, user, session },
      )
      const refresh = issueRefreshToken(
        { issuer, jwtSecret, accessTokenTtlSec, refreshTokenTtlSec },
        { audience, scopes, client, user, session },
      )
      store.createRefreshToken({
        tokenId: refresh.claims.jti,
        sessionId: session.id,
        userId: user.id,
        clientId: client.clientId,
        scopes,
        audience,
        expiresAt: refresh.claims.exp * 1000,
      })

      res.json({
        access_token: access.token,
        refresh_token: refresh.token,
        token_type: 'Bearer',
        expires_in: accessTokenTtlSec,
        scope: scopes.join(' '),
      })
      return
    }

    if (grantType === 'refresh_token') {
      if (!client.grants.includes('refresh_token')) {
        res.status(400).json({ error: 'unauthorized_client' })
        return
      }
      const refreshToken = String(body.refresh_token ?? '')
      if (!refreshToken) {
        res.status(400).json({ error: 'invalid_request' })
        return
      }
      let refreshClaims: AuthJwtClaims
      try {
        refreshClaims = verifySignedJwt(refreshToken, {
          secret: jwtSecret,
          issuer,
          expectedTokenUse: 'refresh',
          audience,
        })
      } catch {
        res.status(400).json({ error: 'invalid_grant' })
        return
      }

      const refreshRecord = store.consumeRefreshToken(refreshClaims.jti)
      if (!refreshRecord) {
        res.status(400).json({ error: 'invalid_grant' })
        return
      }

      const user = store.getUserById(refreshRecord.userId)
      const session = store.getSession(refreshRecord.sessionId)
      if (!user || !session) {
        res.status(400).json({ error: 'invalid_grant' })
        return
      }
      store.touchSession(session.id)

      const scopes = refreshRecord.scopes
      const access = issueAccessToken(
        { issuer, jwtSecret, accessTokenTtlSec, refreshTokenTtlSec },
        { audience: refreshRecord.audience, scopes, client, user, session },
      )
      const rotatedRefresh = issueRefreshToken(
        { issuer, jwtSecret, accessTokenTtlSec, refreshTokenTtlSec },
        { audience: refreshRecord.audience, scopes, client, user, session },
      )
      store.createRefreshToken({
        tokenId: rotatedRefresh.claims.jti,
        sessionId: session.id,
        userId: user.id,
        clientId: client.clientId,
        scopes,
        audience: refreshRecord.audience,
        expiresAt: rotatedRefresh.claims.exp * 1000,
      })

      res.json({
        access_token: access.token,
        refresh_token: rotatedRefresh.token,
        token_type: 'Bearer',
        expires_in: accessTokenTtlSec,
        scope: scopes.join(' '),
      })
      return
    }

    res.status(400).json({ error: 'unsupported_grant_type' })
  })
})

app.post('/oauth/introspect', (req, res) => {
  const body = req.body as Record<string, string | undefined>
  const token = String(body.token ?? '')
  if (!token) {
    res.status(400).json({ active: false })
    return
  }
  try {
    const claims = verifySignedJwt(token, { secret: jwtSecret, issuer })
    const scopes = extractScopesFromClaims(claims)
    res.json({
      active: true,
      sub: claims.sub,
      scope: scopes.join(' '),
      client_id: claims.client_id,
      exp: claims.exp,
      iat: claims.iat,
      aud: claims.aud,
      token_use: claims.token_use,
      org_id: claims.org_id,
      workspace_id: claims.workspace_id,
      role: claims.role,
    })
  } catch {
    res.json({ active: false })
  }
})

app.post('/oauth/revoke', (req, res) => {
  const token = String((req.body as Record<string, string | undefined>)?.token ?? '')
  if (!token) {
    res.status(400).json({ error: 'invalid_request' })
    return
  }
  try {
    const claims = verifySignedJwt(token, { secret: jwtSecret, issuer })
    store.revokeRefreshToken(claims.jti)
    if (claims.sid) {
      store.revokeSession(claims.sid)
    }
  } catch {
    // RFC 7009: always return success-ish response regardless of token validity.
  }
  res.status(200).json({ revoked: true })
})

app.get('/oauth/userinfo', requireJwt({ requiredScopes: ['openid'] }), (_req, res) => {
  const claims = res.locals.claims as AuthJwtClaims
  res.json({
    sub: claims.sub,
    email: claims.email,
    role: claims.role,
    org_id: claims.org_id,
    workspace_id: claims.workspace_id,
  })
})

app.post('/auth/signup', async (req, res, next) => {
  await wrapAsync(next, async () => {
    const body = req.body as Record<string, string | undefined>
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    const firstName = String(body.first_name ?? '').trim()
    const lastName = String(body.last_name ?? '').trim()
    if (!email || !password || !firstName || !lastName) {
      res.status(400).json({ message: 'email, password, first_name and last_name are required' })
      return
    }
    if (password.length < 10) {
      res.status(400).json({ message: 'password must be at least 10 characters' })
      return
    }
    const user = store.createUser({
      email,
      passwordHash: await hashPassword(password),
      firstName,
      lastName,
      orgName: body.org_name,
      workspaceName: body.workspace_name,
    })
    const verifyToken = store.createVerificationToken({
      userId: user.id,
      purpose: 'verify_email',
      ttlSec: emailTokenTtlSec,
    })
    res.status(201).json({
      user: sanitizeUser(user),
      verification: devTokenPayload('email_verification', verifyToken),
    })
  })
})

app.post('/auth/login', async (req, res, next) => {
  await wrapAsync(next, async () => {
    const body = req.body as Record<string, string | undefined>
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    const clientId = String(body.client_id ?? 'cartos-dev')
    const clientSecret = String(body.client_secret ?? 'cartos-dev-secret')
    const audience = sanitizeAudience(body.audience)
    const requestedScope = body.scope

    const client = authenticateOAuthClient({ clients, clientId, clientSecret })
    if (!client || !client.grants.includes('password')) {
      res.status(401).json({ message: 'invalid oauth client for password grant' })
      return
    }

    const user = store.findUserByEmail(email)
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      res.status(401).json({ message: 'invalid credentials' })
      return
    }
    if (!user.emailVerified) {
      res.status(403).json({ message: 'email verification required' })
      return
    }
    if (user.twoFactorEnabled) {
      const otp = String(body.otp ?? '')
      if (!verifyOtp(user.twoFactorSecret, otp) && !store.consumeBackupCode(user.id, otp)) {
        res.status(403).json({ message: 'valid otp is required for this account' })
        return
      }
    }

    const scopes = withRoleScopes(user.role, pickGrantedScopes(client, requestedScope))
    const session = store.createSession({
      userId: user.id,
      clientId: client.clientId,
      deviceName: String(body.device_name ?? 'web'),
      ipAddress: clientIp(req),
      userAgent: req.get('user-agent') ?? 'unknown',
    })
    const access = issueAccessToken(
      { issuer, jwtSecret, accessTokenTtlSec, refreshTokenTtlSec },
      { audience, scopes, client, user, session },
    )
    const refresh = issueRefreshToken(
      { issuer, jwtSecret, accessTokenTtlSec, refreshTokenTtlSec },
      { audience, scopes, client, user, session },
    )
    store.createRefreshToken({
      tokenId: refresh.claims.jti,
      sessionId: session.id,
      userId: user.id,
      clientId: client.clientId,
      scopes,
      audience,
      expiresAt: refresh.claims.exp * 1000,
    })
    res.json({
      access_token: access.token,
      refresh_token: refresh.token,
      expires_in: accessTokenTtlSec,
      token_type: 'Bearer',
      scope: scopes.join(' '),
      user: sanitizeUser(user),
      session: sanitizeSession(session),
    })
  })
})

app.post('/auth/password/forgot', (req, res) => {
  const email = String((req.body as Record<string, string | undefined>)?.email ?? '')
    .trim()
    .toLowerCase()
  const user = store.findUserByEmail(email)
  if (!user) {
    res.status(200).json({ sent: true })
    return
  }
  const token = store.createVerificationToken({ userId: user.id, purpose: 'password_reset', ttlSec: passwordResetTtlSec })
  res.json({ sent: true, reset: devTokenPayload('password_reset', token) })
})

app.post('/auth/password/reset', async (req, res, next) => {
  await wrapAsync(next, async () => {
    const body = req.body as Record<string, string | undefined>
    const token = String(body.token ?? '')
    const newPassword = String(body.new_password ?? '')
    if (!token || !newPassword || newPassword.length < 10) {
      res.status(400).json({ message: 'token and a strong new_password are required' })
      return
    }
    const verification = store.consumeVerificationToken(token, 'password_reset')
    if (!verification) {
      res.status(400).json({ message: 'invalid or expired reset token' })
      return
    }
    store.updatePassword(verification.userId, await hashPassword(newPassword))
    store.revokeAllSessionsForUser(verification.userId)
    res.json({ reset: true })
  })
})

app.post('/auth/email/verify', (req, res) => {
  const token = String((req.body as Record<string, string | undefined>)?.token ?? '')
  const verification = store.consumeVerificationToken(token, 'verify_email')
  if (!verification) {
    res.status(400).json({ message: 'invalid or expired verification token' })
    return
  }
  store.markEmailVerified(verification.userId)
  res.json({ verified: true })
})

app.post('/auth/email/resend', (req, res) => {
  const email = String((req.body as Record<string, string | undefined>)?.email ?? '')
    .trim()
    .toLowerCase()
  const user = store.findUserByEmail(email)
  if (!user) {
    res.status(200).json({ sent: true })
    return
  }
  const token = store.createVerificationToken({ userId: user.id, purpose: 'verify_email', ttlSec: emailTokenTtlSec })
  res.status(200).json({ sent: true, verification: devTokenPayload('email_verification', token) })
})

app.get('/auth/me', requireJwt(), (_req, res) => {
  const claims = res.locals.claims as AuthJwtClaims
  if (!claims.email) {
    res.status(400).json({ message: 'machine token does not map to a user profile' })
    return
  }
  const user = store.findUserByEmail(claims.email)
  if (!user) {
    res.status(404).json({ message: 'user not found' })
    return
  }
  res.json({ user: sanitizeUser(user) })
})

app.get('/auth/sessions', requireJwt(), (_req, res) => {
  const claims = res.locals.claims as AuthJwtClaims
  const sessions = store.listSessionsForUser(claims.sub).map(sanitizeSession)
  res.json({ items: sessions, total: sessions.length })
})

app.delete('/auth/sessions/:sessionId', requireJwt(), (req, res) => {
  const claims = res.locals.claims as AuthJwtClaims
  const sessionId = String(req.params.sessionId ?? '')
  const session = store.getSession(sessionId)
  if (!session || session.userId !== claims.sub) {
    res.status(404).json({ message: 'session not found' })
    return
  }
  store.revokeSession(sessionId)
  res.json({ revoked: true, sessionId })
})

app.delete('/auth/sessions', requireJwt(), (_req, res) => {
  const claims = res.locals.claims as AuthJwtClaims
  store.revokeAllSessionsForUser(claims.sub)
  res.json({ revoked: true })
})

app.post('/auth/2fa/setup', requireJwt(), (_req, res) => {
  const claims = res.locals.claims as AuthJwtClaims
  const user = store.getUserById(claims.sub)
  if (!user) {
    res.status(404).json({ message: 'user not found' })
    return
  }
  const secret = randomCode(6)
  store.setTwoFactorSecret(user.id, secret)
  const backupCodes = store.rotateBackupCodes(user.id)
  res.json({
    secret,
    otp_hint: 'use the numeric secret as one-time code in this dev scaffold',
    backup_codes: backupCodes,
  })
})

app.post('/auth/2fa/enable', requireJwt(), (req, res) => {
  const claims = res.locals.claims as AuthJwtClaims
  const user = store.getUserById(claims.sub)
  if (!user || !user.twoFactorSecret) {
    res.status(400).json({ message: 'setup 2fa before enabling it' })
    return
  }
  const otp = String((req.body as Record<string, string | undefined>)?.otp ?? '')
  if (!verifyOtp(user.twoFactorSecret, otp)) {
    res.status(400).json({ message: 'invalid otp' })
    return
  }
  store.setTwoFactorEnabled(user.id, true)
  res.json({ enabled: true })
})

app.post('/auth/2fa/disable', requireJwt(), (req, res) => {
  const claims = res.locals.claims as AuthJwtClaims
  const otp = String((req.body as Record<string, string | undefined>)?.otp ?? '')
  const user = store.getUserById(claims.sub)
  if (!user || !user.twoFactorSecret) {
    res.status(400).json({ message: '2fa is not enabled' })
    return
  }
  if (!verifyOtp(user.twoFactorSecret, otp) && !store.consumeBackupCode(user.id, otp)) {
    res.status(400).json({ message: 'invalid otp or backup code' })
    return
  }
  store.setTwoFactorEnabled(user.id, false)
  res.json({ enabled: false })
})

app.post('/auth/2fa/backup-codes', requireJwt(), (_req, res) => {
  const claims = res.locals.claims as AuthJwtClaims
  const backupCodes = store.rotateBackupCodes(claims.sub)
  res.json({ backup_codes: backupCodes })
})

app.post('/auth/orgs', requireJwt({ requiredRole: 'admin' }), (req, res) => {
  const body = req.body as Record<string, string | undefined>
  const orgName = String(body.org_name ?? '').trim()
  const workspaceName = String(body.workspace_name ?? 'Default workspace').trim()
  if (!orgName) {
    res.status(400).json({ message: 'org_name is required' })
    return
  }
  const org = store.createOrganization(orgName)
  const workspace = store.createWorkspace(org.id, workspaceName)
  res.status(201).json({ organization: org, workspace })
})

app.get('/auth/google/url', (_req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID ?? 'google-client-id'
  const redirectUri = process.env.GOOGLE_REDIRECT_URI ?? `${issuer}/auth/google/callback`
  const state = randomId('state')
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'offline',
  })
  res.json({
    provider: 'google',
    auth_url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    note: 'Use /auth/google/callback to complete account linking after code exchange.',
  })
})

app.post('/auth/google/callback', (req, res) => {
  const body = req.body as Record<string, string | undefined>
  const googleSub = String(body.google_sub ?? '').trim()
  const email = String(body.email ?? '').trim().toLowerCase()
  if (!googleSub || !email) {
    res.status(400).json({ message: 'google_sub and email are required in this readiness scaffold' })
    return
  }

  let user = store.findUserByGoogleSub(googleSub)
  if (!user) {
    user = store.findUserByEmail(email)
    if (!user) {
      res.status(404).json({ message: 'user not found; signup first, then link google account' })
      return
    }
    store.linkGoogleIdentity(user.id, googleSub)
  }

  res.json({
    linked: true,
    provider: 'google',
    user: sanitizeUser(user),
    note: 'Replace this mock callback with real Google token exchange for production.',
  })
})

app.post('/auth/bootstrap-admin', async (req, res, next) => {
  await wrapAsync(next, async () => {
    if (store.hasUsers() && process.env.AUTH_ALLOW_BOOTSTRAP_ADMIN !== 'true') {
      res.status(403).json({ message: 'bootstrap is disabled once users exist; set AUTH_ALLOW_BOOTSTRAP_ADMIN=true' })
      return
    }
    const body = req.body as Record<string, string | undefined>
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    if (!email || password.length < 10) {
      res.status(400).json({ message: 'email and strong password are required' })
      return
    }
    const existing = store.findUserByEmail(email)
    if (existing) {
      store.markEmailVerified(existing.id)
      res.json({ user: sanitizeUser(existing), note: 'existing user promoted for bootstrap path' })
      return
    }
    const user = store.createUser({
      email,
      passwordHash: await hashPassword(password),
      firstName: 'Bootstrap',
      lastName: 'Admin',
      role: 'admin',
      orgName: 'CartOS',
      workspaceName: 'Primary',
    })
    store.markEmailVerified(user.id)
    res.status(201).json({ user: sanitizeUser(user) })
  })
})

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = error instanceof Error ? error.message : 'internal error'
  res.status(500).json({ message })
})

app.listen(port, () => {
  console.log(`auth-server listening on :${port}`)
})

function parseIntEnv(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

function normalizeIssuer(raw: string): string {
  return raw.replace(/\/$/, '')
}

function uniqueScopes(clientsInput: Array<{ scopes: string[] }>): string[] {
  return [...new Set(clientsInput.flatMap((item) => item.scopes).filter(Boolean))].sort()
}

function sanitizeAudience(audience: string | undefined): string {
  const normalized = String(audience ?? '').trim()
  return normalized || 'cartos-platform'
}

function clientIp(req: Request): string {
  const xf = req.header('x-forwarded-for')
  if (typeof xf === 'string' && xf.length > 0) {
    return xf.split(',')[0]?.trim() ?? 'unknown'
  }
  return req.ip || 'unknown'
}

function devTokenPayload(kind: string, token: string): { kind: string; token: string; note: string } {
  return {
    kind,
    token,
    note: 'development-only token preview; wire this to your email delivery provider in production',
  }
}

function verifyOtp(secret: string | undefined, candidate: string): boolean {
  return Boolean(secret && candidate.trim() && secret === candidate.trim())
}

function withRoleScopes(role: UserRole, scopes: string[]): string[] {
  const implied = roleToScopes(role)
  return [...new Set([...scopes, ...implied])]
}

function roleToScopes(role: UserRole): string[] {
  switch (role) {
    case 'owner':
      return ['admin:*', 'service:*', 'identity:*']
    case 'admin':
      return ['admin:*', 'service:*']
    case 'member':
      return ['service:ai:*', 'service:commerce:*']
    case 'viewer':
    default:
      return ['service:ai:read', 'service:commerce:read']
  }
}

function sanitizeUser(user: {
  id: string
  email: string
  firstName: string
  lastName: string
  role: string
  orgId: string
  workspaceId: string
  emailVerified: boolean
  twoFactorEnabled: boolean
  createdAt: number
  updatedAt: number
  googleSub?: string
}) {
  return {
    id: user.id,
    email: user.email,
    first_name: user.firstName,
    last_name: user.lastName,
    role: user.role,
    org_id: user.orgId,
    workspace_id: user.workspaceId,
    email_verified: user.emailVerified,
    two_factor_enabled: user.twoFactorEnabled,
    google_linked: Boolean(user.googleSub),
    created_at: new Date(user.createdAt).toISOString(),
    updated_at: new Date(user.updatedAt).toISOString(),
  }
}

function sanitizeSession(session: {
  id: string
  deviceName: string
  ipAddress: string
  userAgent: string
  clientId: string
  createdAt: number
  lastSeenAt: number
  revokedAt?: number
}) {
  return {
    id: session.id,
    device_name: session.deviceName,
    ip_address: session.ipAddress,
    user_agent: session.userAgent,
    client_id: session.clientId,
    created_at: new Date(session.createdAt).toISOString(),
    last_seen_at: new Date(session.lastSeenAt).toISOString(),
    revoked_at: session.revokedAt ? new Date(session.revokedAt).toISOString() : null,
  }
}

function requireJwt(input?: { requiredScopes?: string[]; requiredRole?: UserRole }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const token = parseBearerToken(req.header('authorization'))
    if (!token) {
      res.status(401).json({ message: 'bearer token required' })
      return
    }

    let claims: AuthJwtClaims
    try {
      claims = verifySignedJwt(token, {
        secret: jwtSecret,
        issuer,
        expectedTokenUse: 'access',
      })
    } catch (error) {
      res.status(401).json({ message: error instanceof Error ? error.message : 'invalid token' })
      return
    }

    const scopes = extractScopesFromClaims(claims)
    for (const required of input?.requiredScopes ?? []) {
      if (!hasScope(scopes, required)) {
        res.status(403).json({ message: `missing required scope: ${required}` })
        return
      }
    }

    if (input?.requiredRole) {
      const role = (claims.role as UserRole | undefined) ?? 'viewer'
      if (roleRank(role) < roleRank(input.requiredRole)) {
        res.status(403).json({ message: 'insufficient role for this operation' })
        return
      }
    }

    res.locals.claims = claims
    if (claims.sid) {
      store.touchSession(claims.sid)
    }
    next()
  }
}

function roleRank(role: UserRole): number {
  switch (role) {
    case 'owner':
      return 4
    case 'admin':
      return 3
    case 'member':
      return 2
    case 'viewer':
    default:
      return 1
  }
}

async function wrapAsync(next: NextFunction, fn: () => Promise<void>): Promise<void> {
  try {
    await fn()
  } catch (error) {
    next(error)
  }
}
