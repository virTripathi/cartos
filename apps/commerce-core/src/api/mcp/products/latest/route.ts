import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { Modules } from '@medusajs/framework/utils'
import { extractScopesFromClaims, hasScope, parseBearerToken, verifySignedJwt } from '@cartos/utils'
import { mcpApiToken } from '../../../../cartos/env'
import { assertMcpRateLimit } from '../../../../cartos/mcp-rate-limit'
import { listLatestCampaigns } from '../../../../cartos/db/campaigns'

type ProductModule = {
  listAndCountProducts: (
    filters?: Record<string, unknown>,
    config?: { take?: number; order?: Record<string, string> },
  ) => Promise<[Array<Record<string, unknown>>, number]>
}

function clientIp(req: MedusaRequest): string {
  const xf = req.headers['x-forwarded-for']
  if (typeof xf === 'string' && xf.length) return xf.split(',')[0]?.trim() ?? 'unknown'
  return req.ip ?? 'unknown'
}

export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined
  const bearer = parseBearerToken(authHeader)
  const token = mcpApiToken()
  const authIssuer = (process.env.AUTH_ISSUER_URL ?? 'http://127.0.0.1:3005').replace(/\/$/, '')
  const authJwtSecret = process.env.AUTH_JWT_SECRET ?? 'cartos-dev-jwt-secret-change-me'
  const authAudience = process.env.COMMERCE_CORE_AUTH_AUDIENCE ?? 'cartos-platform'

  if (bearer) {
    try {
      const claims = verifySignedJwt(bearer, {
        secret: authJwtSecret,
        issuer: authIssuer,
        audience: authAudience,
        expectedTokenUse: 'access',
      })
      const scopes = extractScopesFromClaims(claims)
      const canRead =
        hasScope(scopes, 'service:commerce:*') ||
        hasScope(scopes, 'service:*') ||
        hasScope(scopes, 'mcp.tools') ||
        hasScope(scopes, 'admin:*')
      if (!canRead) {
        res.status(403).json({ message: 'forbidden: missing commerce scope' })
        return
      }
    } catch {
      res.status(401).json({ message: 'invalid bearer token' })
      return
    }
  } else if (token) {
    const ok = authHeader === `Bearer ${token}`
    if (!ok) {
      res.status(401).json({ message: 'unauthorized' })
      return
    }
  }

  const rpm = Math.max(10, Math.min(600, Number(process.env.MCP_RATE_LIMIT_RPM ?? '120')))
  if (!assertMcpRateLimit(clientIp(req), rpm)) {
    res.status(429).json({ message: 'rate limited' })
    return
  }

  const take = Math.min(50, Math.max(1, Number(req.query.take ?? 20)))
  const pm = req.scope.resolve(Modules.PRODUCT) as unknown as ProductModule
  const [products] = await pm.listAndCountProducts(
    {},
    { take, order: { created_at: 'DESC' } as Record<string, string> },
  )
  const campaigns = await listLatestCampaigns(Math.min(20, take))

  res.status(200).json({
    schema: 'cartos.mcp.products.latest.v1',
    generatedAt: new Date().toISOString(),
    products,
    campaigns,
  })
}
