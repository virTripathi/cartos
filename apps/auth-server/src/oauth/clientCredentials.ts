import crypto from 'node:crypto'

export type OAuthClient = {
  clientId: string
  clientSecret: string
  scopes: string[]
  grants: Array<'client_credentials' | 'password' | 'refresh_token'>
  audiences: string[]
}

const defaultGrants: OAuthClient['grants'] = ['client_credentials', 'password', 'refresh_token']

export function parseClientsFromEnv(): OAuthClient[] {
  const raw = process.env.OAUTH_CLIENTS_JSON
  if (!raw) {
    return [
      {
        clientId: 'cartos-dev',
        clientSecret: 'cartos-dev-secret',
        scopes: [
          'openid',
          'profile',
          'email',
          'tools:*',
          'resources:*',
          'tools:campaigns:read',
          'tools:events:read',
          'tools:workflows:trigger',
          'resources:analytics:read',
          'service:ai:*',
          'service:commerce:*',
          'service:mcp:*',
        ],
        grants: ['client_credentials', 'password', 'refresh_token'],
        audiences: ['cartos-platform', 'ai-engine', 'commerce-core', 'mcp-server'],
      },
    ]
  }

  const parsed = JSON.parse(raw) as unknown
  if (!Array.isArray(parsed)) throw new Error('OAUTH_CLIENTS_JSON must be a JSON array')

  return parsed.map((c) => {
    const obj = c as Record<string, unknown>
    if (typeof obj.clientId !== 'string' || typeof obj.clientSecret !== 'string') {
      throw new Error('Each client must include clientId + clientSecret')
    }
    const grants: OAuthClient['grants'] = Array.isArray(obj.grants)
      ? obj.grants.filter(
          (g): g is 'client_credentials' | 'password' | 'refresh_token' =>
            g === 'client_credentials' || g === 'password' || g === 'refresh_token',
        )
      : defaultGrants

    const audiences = Array.isArray(obj.audiences)
      ? obj.audiences.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
      : ['cartos-platform']

    return {
      clientId: obj.clientId,
      clientSecret: obj.clientSecret,
      scopes: Array.isArray(obj.scopes) ? obj.scopes.filter((s) => typeof s === 'string') : [],
      grants: grants.length > 0 ? grants : defaultGrants,
      audiences: audiences.length > 0 ? audiences : ['cartos-platform'],
    }
  })
}

export function authenticateOAuthClient(input: {
  clients: OAuthClient[]
  clientId: string
  clientSecret: string
}): OAuthClient | null {
  const client = input.clients.find((c) => c.clientId === input.clientId)
  if (!client) return null
  if (client.clientSecret !== input.clientSecret) return null
  return client
}

export function pickGrantedScopes(client: OAuthClient, requestedScope: string | undefined): string[] {
  const allowed = new Set(client.scopes)
  if (!requestedScope) {
    return [...allowed]
  }

  const requested = requestedScope
    .split(' ')
    .map((scope) => scope.trim())
    .filter(Boolean)
  if (requested.length === 0) {
    return [...allowed]
  }
  return requested.filter((scope) => allowed.has(scope) || [...allowed].some((item) => scopeMatch(item, scope)))
}

function scopeMatch(granted: string, required: string): boolean {
  if (granted === '*' || granted === required) return true
  if (granted.endsWith('*')) return required.startsWith(granted.slice(0, -1))
  return false
}

export function randomToken(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(24).toString('base64url')}`
}
