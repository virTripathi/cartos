import http from 'node:http'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { URL } from 'node:url'
import RedisModule from 'ioredis'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { extractScopesFromClaims, parseBearerToken, verifySignedJwt } from '@cartos/utils'
import {
  CallToolRequestSchema,
  ListResourceTemplatesRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
  SubscribeRequestSchema,
  UnsubscribeRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

type ApiScope = string
type ApiKeyStatus = 'active' | 'revoked'

type ApiKeyRecord = {
  id: string
  name: string
  prefix: string
  keyHash: string
  scopes: ApiScope[]
  rateLimitRpm: number
  createdAt: string
  updatedAt: string
  expiresAt?: string
  status: ApiKeyStatus
  lastUsedAt?: string
}

type ClientContext = {
  clientId: string
  apiKeyId: string
  scopes: ApiScope[]
  rateLimitRpm: number
}

type UsageEvent = {
  id: string
  at: string
  clientId: string
  apiKeyId: string
  kind: 'tool' | 'resource' | 'subscription' | 'http'
  operation: string
  success: boolean
  latencyMs: number
  error?: string
}

type RedisLike = {
  status: string
  connect: () => Promise<void>
  incr: (key: string) => Promise<number>
  expire: (key: string, seconds: number) => Promise<number>
}

const RedisCtor = RedisModule as unknown as new (
  url: string,
  options: { lazyConnect: boolean; maxRetriesPerRequest: number },
) => RedisLike

const nowIso = (): string => new Date().toISOString()
const hashSecret = (secret: string): string => createHash('sha256').update(secret).digest('hex')
const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value))
const fallbackNumber = (value: string | undefined, fallback: number): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

const mcpServerVersion = '0.1.0'
const healthPort = fallbackNumber(process.env.MCP_HEALTH_PORT, 3006)
const commerceCoreUrl = (process.env.COMMERCE_CORE_URL ?? 'http://127.0.0.1:9000').replace(/\/$/, '')
const eventEngineUrl = (process.env.EVENT_ENGINE_URL ?? 'http://127.0.0.1:3001').replace(/\/$/, '')
const aiEngineUrl = (process.env.AI_ENGINE_URL ?? 'http://127.0.0.1:3002').replace(/\/$/, '')
const aiDashboardToken = process.env.AI_ENGINE_DASHBOARD_TOKEN ?? process.env.DASHBOARD_AUTH_TOKEN ?? 'cartos-dev-token'
const commerceMcpToken = process.env.COMMERCE_MCP_API_TOKEN ?? process.env.MCP_API_TOKEN
const defaultClientRpm = clamp(fallbackNumber(process.env.MCP_DEFAULT_RPM, 120), 10, 6000)
const adminBootstrapKey = process.env.MCP_BOOTSTRAP_API_KEY?.trim()
const redisUrl = process.env.REDIS_URL?.trim()
const authIssuer = (process.env.AUTH_ISSUER_URL ?? 'http://127.0.0.1:3005').replace(/\/$/, '')
const authJwtSecret = process.env.AUTH_JWT_SECRET ?? 'cartos-dev-jwt-secret-change-me'
const authAudience = process.env.MCP_AUTH_AUDIENCE ?? 'cartos-platform'

class ApiKeyRegistry {
  private readonly keys = new Map<string, ApiKeyRecord>()
  private readonly hashToId = new Map<string, string>()

  constructor() {
    if (adminBootstrapKey) {
      this.ensureBootstrapKey(adminBootstrapKey)
    }
  }

  create(input: {
    name?: string
    scopes: string[]
    expiresAt?: string
    rateLimitRpm?: number
  }): { key: string; record: ApiKeyRecord } {
    const id = `key_${randomUUID().slice(0, 8)}`
    const key = `cartos_${id}_${randomBytes(20).toString('hex')}`
    const createdAt = nowIso()
    const record: ApiKeyRecord = {
      id,
      name: input.name?.trim() || id,
      prefix: key.slice(0, 20),
      keyHash: hashSecret(key),
      scopes: sanitizeScopes(input.scopes),
      rateLimitRpm: clamp(input.rateLimitRpm ?? defaultClientRpm, 10, 6000),
      createdAt,
      updatedAt: createdAt,
      expiresAt: input.expiresAt,
      status: 'active',
    }
    this.keys.set(record.id, record)
    this.hashToId.set(record.keyHash, record.id)
    return { key, record }
  }

  rotate(id: string): { key: string; record: ApiKeyRecord } {
    const existing = this.keys.get(id)
    if (!existing) {
      throw new Error(`api key not found: ${id}`)
    }
    const created = this.create({
      name: existing.name,
      scopes: existing.scopes,
      expiresAt: existing.expiresAt,
      rateLimitRpm: existing.rateLimitRpm,
    })
    existing.status = 'revoked'
    existing.updatedAt = nowIso()
    this.keys.set(existing.id, existing)
    return created
  }

  revoke(id: string): ApiKeyRecord {
    const existing = this.keys.get(id)
    if (!existing) {
      throw new Error(`api key not found: ${id}`)
    }
    existing.status = 'revoked'
    existing.updatedAt = nowIso()
    this.keys.set(existing.id, existing)
    return existing
  }

  list(includeRevoked = true): ApiKeyRecord[] {
    return [...this.keys.values()]
      .filter((item) => (includeRevoked ? true : item.status === 'active'))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  }

  authenticate(rawKey: string | undefined): ApiKeyRecord | undefined {
    if (!rawKey) return undefined
    const keyHash = hashSecret(rawKey)
    const keyId = this.hashToId.get(keyHash)
    if (!keyId) return undefined
    const item = this.keys.get(keyId)
    if (!item || item.status !== 'active') return undefined
    if (item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now()) return undefined
    item.lastUsedAt = nowIso()
    item.updatedAt = item.lastUsedAt
    this.keys.set(item.id, item)
    return item
  }

  private ensureBootstrapKey(raw: string): void {
    const existing = this.authenticate(raw)
    if (existing) return

    const createdAt = nowIso()
    const id = 'bootstrap'
    const record: ApiKeyRecord = {
      id,
      name: 'bootstrap-admin',
      prefix: raw.slice(0, 20),
      keyHash: hashSecret(raw),
      scopes: ['*', 'admin:*'],
      rateLimitRpm: clamp(fallbackNumber(process.env.MCP_BOOTSTRAP_RPM, 1000), 50, 10000),
      createdAt,
      updatedAt: createdAt,
      status: 'active',
    }
    this.keys.set(id, record)
    this.hashToId.set(record.keyHash, id)
  }
}

class UsageStore {
  private readonly items: UsageEvent[] = []
  private readonly maxItems: number

  constructor(maxItems = 5000) {
    this.maxItems = maxItems
  }

  append(event: UsageEvent): void {
    this.items.push(event)
    if (this.items.length > this.maxItems) {
      this.items.splice(0, this.items.length - this.maxItems)
    }
  }

  latest(limit: number): UsageEvent[] {
    return this.items.slice(-Math.max(1, limit))
  }

  summary() {
    const byOperation: Record<string, { total: number; failed: number }> = {}
    for (const item of this.items) {
      const target = byOperation[item.operation] ?? { total: 0, failed: 0 }
      target.total += 1
      if (!item.success) target.failed += 1
      byOperation[item.operation] = target
    }

    return {
      total: this.items.length,
      failed: this.items.filter((item) => !item.success).length,
      byOperation,
      latest: this.latest(20),
    }
  }
}

class ClientRateLimiter {
  private readonly localBuckets = new Map<string, { count: number; resetAt: number }>()
  private readonly redis?: RedisLike

  constructor() {
    if (redisUrl) {
      this.redis = new RedisCtor(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
      })
    }
  }

  async assert(clientId: string, rpm: number): Promise<{ ok: boolean; remaining: number; resetAt: number }> {
    const safeRpm = clamp(rpm, 10, 6000)
    if (!this.redis) {
      return this.localAssert(clientId, safeRpm)
    }
    return this.redisAssert(clientId, safeRpm)
  }

  private localAssert(clientId: string, rpm: number): { ok: boolean; remaining: number; resetAt: number } {
    const key = `${clientId}:${Math.floor(Date.now() / 60_000)}`
    const existing = this.localBuckets.get(key) ?? { count: 0, resetAt: Math.floor(Date.now() / 60_000) * 60_000 + 60_000 }
    existing.count += 1
    this.localBuckets.set(key, existing)
    return {
      ok: existing.count <= rpm,
      remaining: Math.max(0, rpm - existing.count),
      resetAt: existing.resetAt,
    }
  }

  private async redisAssert(clientId: string, rpm: number): Promise<{ ok: boolean; remaining: number; resetAt: number }> {
    const bucket = Math.floor(Date.now() / 60_000)
    const key = `cartos:mcp:ratelimit:${clientId}:${bucket}`
    const resetAt = bucket * 60_000 + 60_000
    try {
      if (this.redis?.status === 'wait') {
        await this.redis.connect()
      }
      const n = await this.redis!.incr(key)
      if (n === 1) {
        await this.redis!.expire(key, 65)
      }
      return { ok: n <= rpm, remaining: Math.max(0, rpm - n), resetAt }
    } catch {
      return this.localAssert(clientId, rpm)
    }
  }
}

const server = new Server(
  { name: 'cartos-mcp', version: mcpServerVersion },
  { capabilities: { tools: { listChanged: true }, resources: { subscribe: true, listChanged: true } } },
)

const apiKeys = new ApiKeyRegistry()
const usage = new UsageStore()
const limiter = new ClientRateLimiter()
const streamBus = new EventEmitter()
const recentWorkflowEvents: Array<Record<string, unknown>> = []
const subscriptions = new Set<string>()

const triggerWorkflowInput = z.object({
  event: z.object({
    type: z.enum(['product.created', 'variant.created']),
    source: z.string().min(1).default('mcp'),
    eventId: z.string().optional(),
    idempotencyKey: z.string().optional(),
    data: z.record(z.string(), z.unknown()),
  }),
})

const fetchCampaignsInput = z.object({
  q: z.string().optional(),
  status: z.enum(['generated', 'fallback', 'failed']).optional(),
  segment: z.string().optional(),
  take: z.number().int().min(1).max(100).optional(),
})

const queryEventsInput = z.object({
  limit: z.number().int().min(1).max(200).optional(),
  type: z.enum(['product.created', 'variant.created']).optional(),
})

const createApiKeyInput = z.object({
  name: z.string().min(1).optional(),
  scopes: z.array(z.string()).min(1).default(['tools:*', 'resources:*']),
  expiresAt: z.string().optional(),
  rateLimitRpm: z.number().int().min(10).max(6000).optional(),
})

const rotateApiKeyInput = z.object({
  keyId: z.string().min(1),
})

const revokeApiKeyInput = z.object({
  keyId: z.string().min(1),
})

const resourceUris = {
  campaigns: 'cartos://campaigns/latest',
  products: 'cartos://products/latest',
  analytics: 'cartos://analytics/usage',
  events: 'cartos://events/recent',
}

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'triggerWorkflow',
      description: 'Trigger Event Engine workflow from a cart event payload.',
      inputSchema: {
        type: 'object',
        properties: {
          event: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['product.created', 'variant.created'] },
              source: { type: 'string' },
              eventId: { type: 'string' },
              idempotencyKey: { type: 'string' },
              data: { type: 'object', additionalProperties: true },
            },
            required: ['type', 'source', 'data'],
          },
        },
        required: ['event'],
      },
    },
    {
      name: 'fetchCampaigns',
      description: 'Fetch AI-engine campaigns with optional filters.',
      inputSchema: {
        type: 'object',
        properties: {
          q: { type: 'string' },
          status: { type: 'string', enum: ['generated', 'fallback', 'failed'] },
          segment: { type: 'string' },
          take: { type: 'number', minimum: 1, maximum: 100 },
        },
      },
    },
    {
      name: 'queryEvents',
      description: 'Query recent MCP-triggered workflow events.',
      inputSchema: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['product.created', 'variant.created'] },
          limit: { type: 'number', minimum: 1, maximum: 200 },
        },
      },
    },
    {
      name: 'createApiKey',
      description: 'Create an MCP API key with scopes and throttling.',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          scopes: { type: 'array', items: { type: 'string' } },
          expiresAt: { type: 'string' },
          rateLimitRpm: { type: 'number', minimum: 10, maximum: 6000 },
        },
        required: ['scopes'],
      },
    },
    {
      name: 'rotateApiKey',
      description: 'Rotate an existing MCP API key.',
      inputSchema: {
        type: 'object',
        properties: { keyId: { type: 'string' } },
        required: ['keyId'],
      },
    },
    {
      name: 'revokeApiKey',
      description: 'Revoke an active MCP API key.',
      inputSchema: {
        type: 'object',
        properties: { keyId: { type: 'string' } },
        required: ['keyId'],
      },
    },
  ],
}))

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      name: 'Campaigns',
      uri: resourceUris.campaigns,
      description: 'Latest campaign records from ai-engine.',
      mimeType: 'application/json',
    },
    {
      name: 'Products',
      uri: resourceUris.products,
      description: 'Latest products/campaign payload from commerce-core MCP endpoint.',
      mimeType: 'application/json',
    },
    {
      name: 'Analytics',
      uri: resourceUris.analytics,
      description: 'MCP usage analytics and operation error rates.',
      mimeType: 'application/json',
    },
    {
      name: 'Events',
      uri: resourceUris.events,
      description: 'Recent event payloads triggered via MCP tools.',
      mimeType: 'application/json',
    },
  ],
}))

server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({
  resourceTemplates: [
    {
      name: 'Campaigns',
      uriTemplate: 'cartos://campaigns/latest{?q,status,segment,take}',
      description: 'Filter campaigns by query/status/segment.',
      mimeType: 'application/json',
    },
    {
      name: 'Products',
      uriTemplate: 'cartos://products/latest{?take}',
      description: 'Read latest products from commerce-core.',
      mimeType: 'application/json',
    },
    {
      name: 'Analytics',
      uriTemplate: 'cartos://analytics/usage{?limit}',
      description: 'Read usage metrics for MCP tools/resources.',
      mimeType: 'application/json',
    },
    {
      name: 'Events',
      uriTemplate: 'cartos://events/recent{?type,limit}',
      description: 'Read recent workflow trigger events.',
      mimeType: 'application/json',
    },
  ],
}))

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const start = Date.now()
  const auth = await authorize(request.params._meta, 'resources:*')
  if (!auth.ok) {
    return resourceError(request.params.uri, auth.message)
  }

  const rate = await limiter.assert(auth.client.clientId, auth.client.rateLimitRpm)
  if (!rate.ok) {
    return resourceError(request.params.uri, `rate limited; retry after ${Math.ceil((rate.resetAt - Date.now()) / 1000)}s`)
  }

  try {
    const payload = await readResourcePayload(request.params.uri)
    usage.append(buildUsage(auth.client, 'resource', `read:${request.params.uri}`, true, Date.now() - start))
    return {
      contents: [{ uri: request.params.uri, mimeType: 'application/json', text: JSON.stringify(payload, null, 2) }],
    }
  } catch (error) {
    usage.append(
      buildUsage(
        auth.client,
        'resource',
        `read:${request.params.uri}`,
        false,
        Date.now() - start,
        error instanceof Error ? error.message : String(error),
      ),
    )
    return resourceError(request.params.uri, error instanceof Error ? error.message : String(error))
  }
})

server.setRequestHandler(SubscribeRequestSchema, async (request) => {
  const auth = await authorize(request.params._meta, 'resources:*')
  if (!auth.ok) return {}

  subscriptions.add(request.params.uri)
  usage.append(buildUsage(auth.client, 'subscription', `subscribe:${request.params.uri}`, true, 0))
  return {}
})

server.setRequestHandler(UnsubscribeRequestSchema, async (request) => {
  const auth = await authorize(request.params._meta, 'resources:*')
  if (!auth.ok) return {}

  subscriptions.delete(request.params.uri)
  usage.append(buildUsage(auth.client, 'subscription', `unsubscribe:${request.params.uri}`, true, 0))
  return {}
})

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const start = Date.now()
  const requiredScope = toolScope(request.params.name)
  const auth = await authorize(request.params._meta, requiredScope)
  if (!auth.ok) {
    return toolError(auth.message)
  }

  const rate = await limiter.assert(auth.client.clientId, auth.client.rateLimitRpm)
  if (!rate.ok) {
    return toolError(`rate limited; retry after ${Math.ceil((rate.resetAt - Date.now()) / 1000)}s`)
  }

  let success = false
  let failureMessage: string | undefined
  try {
    switch (request.params.name) {
      case 'triggerWorkflow': {
        const input = triggerWorkflowInput.parse(request.params.arguments ?? {})
        const response = await postJson(`${eventEngineUrl}/webhooks/commerce`, input.event)
        const eventRecord = {
          ...input.event,
          acceptedAt: nowIso(),
          result: response.body,
        }
        recentWorkflowEvents.push(eventRecord)
        if (recentWorkflowEvents.length > 500) recentWorkflowEvents.splice(0, recentWorkflowEvents.length - 500)
        await publishResourceUpdate(resourceUris.events)
        success = true
        return toolSuccess(response.body)
      }
      case 'fetchCampaigns': {
        const input = fetchCampaignsInput.parse(request.params.arguments ?? {})
        const data = await getCampaigns(input)
        await publishResourceUpdate(resourceUris.campaigns)
        success = true
        return toolSuccess(data)
      }
      case 'queryEvents': {
        const input = queryEventsInput.parse(request.params.arguments ?? {})
        const filtered = recentWorkflowEvents
          .filter((item) => (input.type ? item.type === input.type : true))
          .slice(-(input.limit ?? 50))
        success = true
        return toolSuccess({ items: filtered, total: filtered.length })
      }
      case 'createApiKey': {
        const input = createApiKeyInput.parse(request.params.arguments ?? {})
        const created = apiKeys.create(input)
        success = true
        return toolSuccess({
          key: created.key,
          record: redactKey(created.record),
          note: 'Store this key now; it is only shown once.',
        })
      }
      case 'rotateApiKey': {
        const input = rotateApiKeyInput.parse(request.params.arguments ?? {})
        const rotated = apiKeys.rotate(input.keyId)
        success = true
        return toolSuccess({
          key: rotated.key,
          record: redactKey(rotated.record),
          note: 'Store this new key now; the previous key has been revoked.',
        })
      }
      case 'revokeApiKey': {
        const input = revokeApiKeyInput.parse(request.params.arguments ?? {})
        const revoked = apiKeys.revoke(input.keyId)
        success = true
        return toolSuccess({ record: redactKey(revoked) })
      }
      default:
        failureMessage = `unknown tool: ${request.params.name}`
        return toolError(`unknown tool: ${request.params.name}`)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    failureMessage = message
    return toolError(message)
  } finally {
    if (request.params.name !== 'queryEvents') {
      await publishResourceUpdate(resourceUris.analytics)
    }
    usage.append(buildUsage(auth.client, 'tool', request.params.name, success, Date.now() - start, failureMessage))
  }
})

const healthServer = http.createServer((req, res) => {
  void handleHttpRequest(req, res)
})

healthServer.listen(healthPort, '127.0.0.1', () => {
  console.log(`[mcp-server] health: http://127.0.0.1:${healthPort}/__cartos/health`)
  console.log(`[mcp-server] discovery: http://127.0.0.1:${healthPort}/__cartos/discovery`)
  if (adminBootstrapKey) {
    console.log(`[mcp-server] bootstrap API key active with admin scopes; prefix: ${adminBootstrapKey.slice(0, 12)}...`)
  }
})

const transport = new StdioServerTransport()
await server.connect(transport)

async function handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`)

  if (req.method === 'GET' && url.pathname === '/__cartos/health') {
    writeJson(res, 200, {
      ok: true,
      service: '@cartos/mcp-server',
      transport: 'stdio',
      version: mcpServerVersion,
      subscriptions: subscriptions.size,
    })
    return
  }

  if (req.method === 'GET' && url.pathname === '/__cartos/discovery') {
    writeJson(res, 200, {
      service: '@cartos/mcp-server',
      version: mcpServerVersion,
      auth: {
        modes: ['apiKey', 'oauth_bearer_jwt'],
        apiKey: {
          metaField: 'cartosApiKey',
          header: 'x-cartos-api-key',
        },
        oauth: {
          header: 'authorization',
          issuer: authIssuer,
          audience: authAudience,
          tokenIntrospection: `${authIssuer}/oauth/introspect`,
        },
      },
      tools: [
        'triggerWorkflow',
        'fetchCampaigns',
        'queryEvents',
        'createApiKey',
        'rotateApiKey',
        'revokeApiKey',
      ],
      resources: Object.values(resourceUris),
      subscriptions: {
        mcp: 'resources/subscribe',
        http: '/__cartos/stream',
      },
    })
    return
  }

  if (req.method === 'GET' && url.pathname === '/__cartos/stream') {
    const auth = await authorize(
      {
        cartosApiKey: req.headers['x-cartos-api-key'],
        authorization: req.headers.authorization,
      },
      'resources:*',
    )
    if (!auth.ok) {
      writeJson(res, 401, { message: auth.message })
      return
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    })
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, at: nowIso() })}\n\n`)
    const listener = (event: Record<string, unknown>) => {
      res.write(`event: update\ndata: ${JSON.stringify(event)}\n\n`)
    }
    streamBus.on('update', listener)
    const heartbeat = setInterval(() => {
      res.write(`event: heartbeat\ndata: ${JSON.stringify({ at: nowIso() })}\n\n`)
    }, 15000)

    req.on('close', () => {
      clearInterval(heartbeat)
      streamBus.off('update', listener)
      res.end()
    })
    return
  }

  if (req.method === 'GET' && url.pathname === '/__cartos/analytics') {
    const auth = await authorize(
      {
        cartosApiKey: req.headers['x-cartos-api-key'],
        authorization: req.headers.authorization,
      },
      'resources:analytics:read',
    )
    if (!auth.ok) {
      writeJson(res, 401, { message: auth.message })
      return
    }
    writeJson(res, 200, usage.summary())
    return
  }

  if (req.method === 'GET' && url.pathname.startsWith('/__cartos/resources/')) {
    const auth = await authorize(
      {
        cartosApiKey: req.headers['x-cartos-api-key'],
        authorization: req.headers.authorization,
      },
      'resources:*',
    )
    if (!auth.ok) {
      writeJson(res, 401, { message: auth.message })
      return
    }
    const resourceName = url.pathname.split('/').pop() ?? ''
    const uri = {
      campaigns: resourceUris.campaigns,
      products: resourceUris.products,
      analytics: resourceUris.analytics,
      events: resourceUris.events,
    }[resourceName as 'campaigns' | 'products' | 'analytics' | 'events']
    if (!uri) {
      writeJson(res, 404, { message: 'unknown resource' })
      return
    }
    const resource = await readResourcePayload(uri)
    writeJson(res, 200, resource)
    return
  }

  if (req.method === 'POST' && url.pathname === '/__cartos/keys') {
    const auth = await authorize(
      {
        cartosApiKey: req.headers['x-cartos-api-key'],
        authorization: req.headers.authorization,
      },
      'admin:*',
    )
    if (!auth.ok) {
      writeJson(res, 401, { message: auth.message })
      return
    }
    const body = await readJsonBody(req)
    const input = createApiKeyInput.parse(body)
    const created = apiKeys.create(input)
    writeJson(res, 201, { key: created.key, record: redactKey(created.record) })
    return
  }

  writeJson(res, 404, { message: 'not found' })
}

function sanitizeScopes(scopes: string[]): string[] {
  const cleaned = scopes.map((scope) => scope.trim()).filter(Boolean)
  return cleaned.length > 0 ? [...new Set(cleaned)] : ['resources:*']
}

function scopeMatches(granted: string, required: string): boolean {
  if (granted === '*' || granted === required) return true
  if (granted.endsWith('*')) {
    const prefix = granted.slice(0, -1)
    return required.startsWith(prefix)
  }
  return false
}

function hasScope(scopes: string[], required: string): boolean {
  return scopes.some((scope) => scopeMatches(scope, required))
}

async function authorize(
  meta: Record<string, unknown> | undefined,
  requiredScope: string,
): Promise<{ ok: true; client: ClientContext } | { ok: false; message: string }> {
  const bearerCandidate = parseBearerToken(firstString(meta?.authorization) ?? firstString(meta?.bearerToken))
  if (bearerCandidate) {
    try {
      const claims = verifySignedJwt(bearerCandidate, {
        secret: authJwtSecret,
        issuer: authIssuer,
        audience: authAudience,
        expectedTokenUse: 'access',
      })
      const tokenScopes = extractScopesFromClaims(claims)
      if (!hasScope(tokenScopes, requiredScope)) {
        return { ok: false, message: `forbidden: missing scope "${requiredScope}"` }
      }
      return {
        ok: true,
        client: {
          clientId: String(claims.client_id ?? claims.sub),
          apiKeyId: `oauth:${claims.jti}`,
          scopes: tokenScopes,
          rateLimitRpm: clamp(fallbackNumber(process.env.MCP_OAUTH_RPM, 2000), 10, 6000),
        },
      }
    } catch (error) {
      return { ok: false, message: `unauthorized: invalid bearer token (${error instanceof Error ? error.message : 'invalid'})` }
    }
  }

  const keyCandidate = firstString(meta?.cartosApiKey) ?? firstString(meta?.apiKey)
  const key = apiKeys.authenticate(keyCandidate)
  if (!key) {
    return { ok: false, message: 'unauthorized: missing or invalid API key or bearer token' }
  }
  if (!hasScope(key.scopes, requiredScope)) {
    return { ok: false, message: `forbidden: missing scope "${requiredScope}"` }
  }
  return {
    ok: true,
    client: {
      clientId: key.id,
      apiKeyId: key.id,
      scopes: key.scopes,
      rateLimitRpm: key.rateLimitRpm,
    },
  }
}

async function getCampaigns(input: z.infer<typeof fetchCampaignsInput>): Promise<unknown> {
  const u = new URL('/__cartos/campaigns', aiEngineUrl)
  if (input.q) u.searchParams.set('q', input.q)
  if (input.status) u.searchParams.set('status', input.status)
  if (input.segment) u.searchParams.set('segment', input.segment)
  const response = await fetch(u, {
    headers: {
      'x-cartos-auth-token': aiDashboardToken,
      'x-cartos-role': 'viewer',
      accept: 'application/json',
    },
  })
  if (!response.ok) {
    throw new Error(`ai-engine campaigns failed: ${response.status}`)
  }
  const body = (await response.json()) as { items?: unknown[]; total?: number }
  return {
    items: (body.items ?? []).slice(0, input.take ?? 50),
    total: body.total ?? 0,
  }
}

async function readResourcePayload(uriRaw: string): Promise<unknown> {
  const uri = new URL(uriRaw)
  if (uri.protocol !== 'cartos:') {
    throw new Error(`unsupported resource protocol: ${uri.protocol}`)
  }

  if (uri.host === 'campaigns' && uri.pathname === '/latest') {
    const data = await getCampaigns({
      q: uri.searchParams.get('q') ?? undefined,
      status: parseStatus(uri.searchParams.get('status')),
      segment: uri.searchParams.get('segment') ?? undefined,
      take: parseIntOrUndefined(uri.searchParams.get('take')),
    })
    return { schema: 'cartos.mcp.resources.campaigns.v1', generatedAt: nowIso(), ...object(data) }
  }

  if (uri.host === 'products' && uri.pathname === '/latest') {
    const take = clamp(parseIntOrUndefined(uri.searchParams.get('take')) ?? 20, 1, 50)
    const target = new URL('/mcp/products/latest', commerceCoreUrl)
    target.searchParams.set('take', String(take))
    const headers: Record<string, string> = { accept: 'application/json' }
    if (commerceMcpToken) {
      headers.authorization = `Bearer ${commerceMcpToken}`
    }
    const response = await fetch(target, { headers })
    if (!response.ok) {
      throw new Error(`commerce-core products failed: ${response.status}`)
    }
    return await response.json()
  }

  if (uri.host === 'analytics' && uri.pathname === '/usage') {
    const limit = clamp(parseIntOrUndefined(uri.searchParams.get('limit')) ?? 100, 1, 500)
    return {
      schema: 'cartos.mcp.resources.analytics.v1',
      generatedAt: nowIso(),
      summary: usage.summary(),
      latest: usage.latest(limit),
    }
  }

  if (uri.host === 'events' && uri.pathname === '/recent') {
    const type = parseEventType(uri.searchParams.get('type'))
    const limit = clamp(parseIntOrUndefined(uri.searchParams.get('limit')) ?? 50, 1, 200)
    const items = recentWorkflowEvents
      .filter((item) => (type ? item.type === type : true))
      .slice(-limit)
    return {
      schema: 'cartos.mcp.resources.events.v1',
      generatedAt: nowIso(),
      items,
      total: items.length,
    }
  }

  throw new Error(`unknown resource uri: ${uriRaw}`)
}

async function publishResourceUpdate(uri: string): Promise<void> {
  if (subscriptions.has(uri)) {
    await server.sendResourceUpdated({ uri })
  }
  streamBus.emit('update', { uri, at: nowIso() })
}

async function postJson(url: string, payload: unknown): Promise<{ status: number; body: unknown }> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(payload),
  })
  let body: unknown
  try {
    body = await response.json()
  } catch {
    body = { message: 'non-json response' }
  }
  if (!response.ok) {
    throw new Error(`request failed (${response.status})`)
  }
  return { status: response.status, body }
}

function toolScope(name: string): string {
  switch (name) {
    case 'triggerWorkflow':
      return 'tools:workflows:trigger'
    case 'fetchCampaigns':
      return 'tools:campaigns:read'
    case 'queryEvents':
      return 'tools:events:read'
    case 'createApiKey':
    case 'rotateApiKey':
    case 'revokeApiKey':
      return 'admin:*'
    default:
      return 'tools:*'
  }
}

function toolSuccess(payload: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
    structuredContent: object(payload),
  }
}

function toolError(message: string) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify({ error: message }, null, 2) }],
    isError: true,
  }
}

function resourceError(uri: string, message: string) {
  return {
    contents: [{ uri, mimeType: 'application/json', text: JSON.stringify({ error: message }, null, 2) }],
  }
}

function buildUsage(
  client: ClientContext,
  kind: UsageEvent['kind'],
  operation: string,
  success: boolean,
  latencyMs: number,
  error?: string,
): UsageEvent {
  return {
    id: randomUUID(),
    at: nowIso(),
    clientId: client.clientId,
    apiKeyId: client.apiKeyId,
    kind,
    operation,
    success,
    latencyMs,
    error,
  }
}

function redactKey(record: ApiKeyRecord) {
  return {
    id: record.id,
    name: record.name,
    prefix: record.prefix,
    scopes: record.scopes,
    rateLimitRpm: record.rateLimitRpm,
    status: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    expiresAt: record.expiresAt,
    lastUsedAt: record.lastUsedAt,
  }
}

function parseIntOrUndefined(value: string | null): number | undefined {
  if (!value) return undefined
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

function parseStatus(value: string | null): 'generated' | 'fallback' | 'failed' | undefined {
  if (value === 'generated' || value === 'fallback' || value === 'failed') return value
  return undefined
}

function parseEventType(value: string | null): 'product.created' | 'variant.created' | undefined {
  if (value === 'product.created' || value === 'variant.created') return value
  return undefined
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : { value }
}

function firstString(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (Array.isArray(value)) {
    const first = value[0]
    return typeof first === 'string' && first.trim() ? first.trim() : undefined
  }
  return undefined
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  if (chunks.length === 0) return {}
  const text = Buffer.concat(chunks).toString('utf8')
  return text.length ? JSON.parse(text) : {}
}

function writeJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(payload))
}
