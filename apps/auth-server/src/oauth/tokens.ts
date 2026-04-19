import crypto from 'node:crypto'
import { createSignedJwt, type AuthJwtClaims } from '@cartos/utils'
import type { OAuthClient } from './clientCredentials'
import type { SessionRecord, UserRecord } from '../identity/store'

export type TokenConfig = {
  issuer: string
  jwtSecret: string
  accessTokenTtlSec: number
  refreshTokenTtlSec: number
}

export type AccessTokenContext = {
  audience: string
  scopes: string[]
  client: OAuthClient
  user?: UserRecord
  session?: SessionRecord
}

export function issueAccessToken(config: TokenConfig, ctx: AccessTokenContext): { token: string; claims: AuthJwtClaims } {
  const nowSec = Math.floor(Date.now() / 1000)
  const exp = nowSec + config.accessTokenTtlSec
  const claims: AuthJwtClaims = {
    iss: config.issuer,
    aud: ctx.audience,
    sub: ctx.user ? ctx.user.id : ctx.client.clientId,
    iat: nowSec,
    exp,
    jti: randomJti(),
    token_use: 'access',
    scope: ctx.scopes.join(' '),
    client_id: ctx.client.clientId,
    sid: ctx.session?.id,
  }

  if (ctx.user) {
    claims.email = ctx.user.email
    claims.role = ctx.user.role
    claims.org_id = ctx.user.orgId
    claims.workspace_id = ctx.user.workspaceId
  }

  const token = createSignedJwt(claims, config.jwtSecret)
  return { token, claims }
}

export function issueRefreshToken(config: TokenConfig, ctx: AccessTokenContext): { token: string; claims: AuthJwtClaims } {
  const nowSec = Math.floor(Date.now() / 1000)
  const exp = nowSec + config.refreshTokenTtlSec
  const claims: AuthJwtClaims = {
    iss: config.issuer,
    aud: ctx.audience,
    sub: ctx.user ? ctx.user.id : ctx.client.clientId,
    iat: nowSec,
    exp,
    jti: randomJti(),
    token_use: 'refresh',
    scope: ctx.scopes.join(' '),
    client_id: ctx.client.clientId,
    sid: ctx.session?.id,
  }
  if (ctx.user) {
    claims.email = ctx.user.email
    claims.role = ctx.user.role
    claims.org_id = ctx.user.orgId
    claims.workspace_id = ctx.user.workspaceId
  }
  const token = createSignedJwt(claims, config.jwtSecret)
  return { token, claims }
}

function randomJti(): string {
  return crypto.randomBytes(16).toString('hex')
}
