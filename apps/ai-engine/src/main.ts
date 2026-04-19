import express, { type Request, type Response, type NextFunction } from 'express'
import { z } from 'zod'
import {
  extractScopesFromClaims,
  hasScope,
  parseBearerToken,
  verifySignedJwt,
  type AuthJwtClaims,
} from '@cartos/utils'
import { ContextBuilder } from './contextBuilder'
import { CampaignStore } from './campaignStore'
import { CampaignService } from './campaignService'
import { campaignIntentSchema, generateCampaignRequestSchema, supportedChannels } from './domain'
import { ModelRouter } from './llm'

const processBodySchema = z.object({
  event: z.unknown(),
  intent: campaignIntentSchema.optional(),
  channels: z.array(z.enum(supportedChannels)).optional(),
  segment: z.string().optional(),
})

const refineBodySchema = z.object({
  engagementRate: z.number().min(0).max(1).optional(),
  deliveryRate: z.number().min(0).max(1).optional(),
  notes: z.string().min(3).max(1000).optional(),
})

const dashboardRoleSchema = z.enum(['viewer', 'analyst', 'admin'])
type DashboardRole = z.infer<typeof dashboardRoleSchema>

const app = express()
app.use(express.json({ limit: '1mb' }))
const authIssuer = (process.env.AUTH_ISSUER_URL ?? 'http://127.0.0.1:3005').replace(/\/$/, '')
const authJwtSecret = process.env.AUTH_JWT_SECRET ?? 'cartos-dev-jwt-secret-change-me'
const authAudience = process.env.AI_ENGINE_AUTH_AUDIENCE ?? 'cartos-platform'

const healthPayload = { ok: true as const, service: '@cartos/ai-engine' }
const store = new CampaignStore()
const campaignService = new CampaignService(new ModelRouter(), new ContextBuilder(), store)

app.get('/health', (_req, res) => res.json(healthPayload))
app.get('/__cartos/health', (_req, res) => res.json(healthPayload))

app.post('/internal/process', (req, res, next) => {
  void (async () => {
    const body = processBodySchema.parse(req.body)
    const campaign = await campaignService.generateFromEvent({
      event: body.event,
      intent: body.intent,
      channels: body.channels,
      segment: body.segment,
    })
    res.status(202).json({ ok: true, campaignId: campaign.campaignId, status: campaign.status })
  })().catch(next)
})

app.use('/__cartos', authenticateDashboard)

app.post('/__cartos/campaigns/generate', requireRole('analyst'), (req, res, next) => {
  void (async () => {
    const body = generateCampaignRequestSchema.parse(req.body)
    const campaign = await campaignService.generateFromEvent({
      event: body.event,
      intent: body.intent,
      channels: body.channels,
      segment: body.segment,
    })
    res.status(201).json({ campaign })
  })().catch(next)
})

app.get('/__cartos/campaigns', requireRole('viewer'), (req, res) => {
  const statusRaw = firstValue(req.query.status)
  const status =
    statusRaw === 'generated' || statusRaw === 'fallback' || statusRaw === 'failed' ? statusRaw : undefined

  const items = campaignService.listCampaigns({
    query: firstValue(req.query.q),
    status,
    segment: firstValue(req.query.segment),
  })
  res.json({ items, total: items.length })
})

app.get('/__cartos/campaigns/:campaignId', requireRole('viewer'), (req, res) => {
  const campaignId = firstValue(req.params.campaignId)
  if (!campaignId) {
    res.status(400).json({ message: 'campaignId is required' })
    return
  }
  const item = campaignService.getCampaign(campaignId)
  if (!item) {
    res.status(404).json({ message: 'campaign not found' })
    return
  }
  res.json({ campaign: item })
})

app.post('/__cartos/campaigns/:campaignId/refine', requireRole('analyst'), (req, res, next) => {
  void (async () => {
    const body = refineBodySchema.parse(req.body)
    const campaignId = firstValue(req.params.campaignId)
    if (!campaignId) {
      res.status(400).json({ message: 'campaignId is required' })
      return
    }
    const campaign = await campaignService.refineCampaign(campaignId, body)
    res.status(200).json({ campaign })
  })().catch(next)
})

app.get('/__cartos/workflows', requireRole('viewer'), (_req, res) => {
  const nodes = campaignService.listCampaigns({}).map((item) => ({
    id: item.campaignId,
    label: item.activeVersion.strategy.summary.slice(0, 60),
    status: item.status,
    versions: item.versions.length,
  }))

  const edges = nodes.slice(1).map((node, idx) => ({
    id: `${nodes[idx]?.id ?? 'start'}->${node.id}`,
    source: nodes[idx]?.id ?? 'start',
    target: node.id,
    kind: 'sequence',
  }))

  res.json({ nodes, edges, total: nodes.length })
})

app.get('/__cartos/dashboard', requireRole('viewer'), (_req, res) => {
  const campaigns = campaignService.listCampaigns({})
  const html = renderDashboardHtml(campaigns.length)
  res.type('html').send(html)
})

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof z.ZodError) {
    res.status(400).json({ message: 'invalid request', issues: error.issues })
    return
  }
  const message = error instanceof Error ? error.message : 'internal error'
  res.status(500).json({ message })
})

const port = Number(process.env.PORT ?? 3002)
app.listen(port, () => {
  console.log(`ai-engine listening on :${port}`)
})

function authenticateDashboard(req: Request, res: Response, next: NextFunction): void {
  const bearerToken = parseBearerToken(req.header('authorization'))
  if (bearerToken) {
    try {
      const claims = verifySignedJwt(bearerToken, {
        secret: authJwtSecret,
        issuer: authIssuer,
        audience: authAudience,
        expectedTokenUse: 'access',
      })
      const scopes = extractScopesFromClaims(claims)
      if (!hasScope(scopes, 'service:ai:*') && !hasScope(scopes, 'service:*') && !hasScope(scopes, 'admin:*')) {
        res.status(403).json({ message: 'forbidden: missing AI service scope' })
        return
      }
      res.locals.dashboardRole = roleFromClaims(claims)
      res.locals.authClaims = claims
      next()
      return
    } catch {
      res.status(401).json({ message: 'invalid bearer token' })
      return
    }
  }

  const token = String(req.header('x-cartos-auth-token') ?? '')
  const expected = process.env.DASHBOARD_AUTH_TOKEN ?? 'cartos-dev-token'
  const roleHeader = String(req.header('x-cartos-role') ?? 'viewer')
  const roleResult = dashboardRoleSchema.safeParse(roleHeader)

  if (token !== expected || !roleResult.success) {
    res.status(401).json({ message: 'unauthorized for dashboard routes' })
    return
  }

  res.locals.dashboardRole = roleResult.data
  next()
}

function requireRole(minRole: DashboardRole) {
  const rank: Record<DashboardRole, number> = { viewer: 1, analyst: 2, admin: 3 }
  return (_req: Request, res: Response, next: NextFunction) => {
    const role = (res.locals.dashboardRole as DashboardRole | undefined) ?? 'viewer'
    if (rank[role] < rank[minRole]) {
      res.status(403).json({ message: 'forbidden for role' })
      return
    }
    next()
  }
}

function renderDashboardHtml(totalCampaigns: number): string {
  return [
    '<!doctype html>',
    '<html><head><meta charset="utf-8" /><title>CartOS Campaign Dashboard</title></head>',
    '<body style="font-family: sans-serif; margin: 2rem;">',
    '<h1>CartOS Campaign Dashboard</h1>',
    `<p>Total campaigns generated: <strong>${totalCampaigns}</strong></p>`,
    '<p>Use API endpoints for list/filter/view:</p>',
    '<ul>',
    '<li>GET /__cartos/campaigns?q=&segment=&status=</li>',
    '<li>GET /__cartos/campaigns/:campaignId</li>',
    '<li>GET /__cartos/workflows</li>',
    '</ul>',
    '</body></html>',
  ].join('')
}

function firstValue(input: unknown): string | undefined {
  if (typeof input === 'string') return input
  if (Array.isArray(input)) {
    const first = input[0]
    return typeof first === 'string' ? first : undefined
  }
  return undefined
}

function roleFromClaims(claims: AuthJwtClaims): DashboardRole {
  const role = String(claims.role ?? '').toLowerCase()
  if (role === 'owner' || role === 'admin') return 'admin'
  if (role === 'member') return 'analyst'
  return 'viewer'
}
