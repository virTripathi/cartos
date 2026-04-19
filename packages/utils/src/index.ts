export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function requireEnv(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`Missing required env var: ${name}`)
  return v
}

export function optionalEnv(name: string, fallback: string): string {
  return process.env[name] ?? fallback
}

type JwtHeader = {
  alg: 'HS256'
  typ: 'JWT'
}

export type AuthJwtClaims = {
  iss: string
  aud: string | string[]
  sub: string
  exp: number
  iat: number
  jti: string
  scope?: string
  token_use?: 'access' | 'refresh'
  role?: string
  email?: string
  org_id?: string
  workspace_id?: string
  client_id?: string
  sid?: string
  [key: string]: unknown
}

export class JwtValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'JwtValidationError'
  }
}

function encodeBase64Url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url')
}

function decodeBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8')
}

function safeParseJson<T>(input: string): T {
  return JSON.parse(input) as T
}

function signHs256(data: string, secret: string): string {
  const crypto = require('node:crypto') as typeof import('node:crypto')
  return crypto.createHmac('sha256', secret).update(data).digest('base64url')
}

function timingSafeEqualText(a: string, b: string): boolean {
  const crypto = require('node:crypto') as typeof import('node:crypto')
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) {
    return false
  }
  return crypto.timingSafeEqual(ab, bb)
}

export function createSignedJwt(claims: AuthJwtClaims, secret: string): string {
  const header: JwtHeader = { alg: 'HS256', typ: 'JWT' }
  const encodedHeader = encodeBase64Url(JSON.stringify(header))
  const encodedPayload = encodeBase64Url(JSON.stringify(claims))
  const signingInput = `${encodedHeader}.${encodedPayload}`
  const signature = signHs256(signingInput, secret)
  return `${signingInput}.${signature}`
}

export function parseBearerToken(value: string | undefined | null): string | null {
  if (!value) return null
  const normalized = value.trim()
  if (!normalized.toLowerCase().startsWith('bearer ')) return null
  const token = normalized.slice(7).trim()
  return token.length > 0 ? token : null
}

export function verifySignedJwt(
  token: string,
  options: {
    secret: string
    issuer?: string
    audience?: string
    expectedTokenUse?: 'access' | 'refresh'
    clockSkewSec?: number
  },
): AuthJwtClaims {
  const parts = token.split('.')
  if (parts.length !== 3) {
    throw new JwtValidationError('invalid token format')
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    throw new JwtValidationError('invalid token structure')
  }

  const header = safeParseJson<JwtHeader>(decodeBase64Url(encodedHeader))
  if (header.alg !== 'HS256' || header.typ !== 'JWT') {
    throw new JwtValidationError('unsupported jwt header')
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`
  const expectedSignature = signHs256(signingInput, options.secret)
  if (!timingSafeEqualText(encodedSignature, expectedSignature)) {
    throw new JwtValidationError('invalid jwt signature')
  }

  const claims = safeParseJson<AuthJwtClaims>(decodeBase64Url(encodedPayload))
  const nowSec = Math.floor(Date.now() / 1000)
  const skew = Math.max(0, options.clockSkewSec ?? 30)

  if (typeof claims.exp !== 'number' || nowSec - skew >= claims.exp) {
    throw new JwtValidationError('token expired')
  }

  if (typeof claims.iat !== 'number' || claims.iat > nowSec + skew) {
    throw new JwtValidationError('token issued in the future')
  }

  if (options.issuer && claims.iss !== options.issuer) {
    throw new JwtValidationError('unexpected token issuer')
  }

  if (options.audience) {
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
    if (!audiences.includes(options.audience)) {
      throw new JwtValidationError('unexpected token audience')
    }
  }

  if (options.expectedTokenUse && claims.token_use !== options.expectedTokenUse) {
    throw new JwtValidationError('unexpected token usage')
  }

  return claims
}

export function extractScopesFromClaims(claims: AuthJwtClaims): string[] {
  const raw = typeof claims.scope === 'string' ? claims.scope : ''
  return raw
    .split(' ')
    .map((scope) => scope.trim())
    .filter(Boolean)
}

export function hasScope(scopes: string[], requiredScope: string): boolean {
  return scopes.some((scope) => {
    if (scope === '*' || scope === requiredScope) return true
    if (scope.endsWith('*')) return requiredScope.startsWith(scope.slice(0, -1))
    return false
  })
}
