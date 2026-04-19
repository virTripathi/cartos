import { optionalEnv } from '@cartos/utils'

export function redisUrl(): string | undefined {
  const u = process.env.REDIS_URL?.trim()
  return u || undefined
}

export function ollamaHost(): string {
  return optionalEnv('OLLAMA_HOST', 'http://127.0.0.1:11434').replace(/\/$/, '')
}

export function ollamaModel(): string {
  return optionalEnv('OLLAMA_MODEL', 'llama3.2')
}

export function marketingWorkerEnabled(): boolean {
  return optionalEnv('CARTOS_MARKETING_WORKER', 'true') !== 'false'
}

export function enabledOutboundChannels(): string[] {
  const raw = optionalEnv('CARTOS_OUTBOUND_CHANNELS', 'email,telegram,discord')
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
}

export function mcpApiToken(): string | undefined {
  const t = process.env.MCP_API_TOKEN?.trim()
  return t || undefined
}

export function publicStoreUrl(): string {
  return optionalEnv('STORE_PUBLIC_URL', 'http://localhost:3000').replace(/\/$/, '')
}

export function rateLimitPerMinute(): number {
  const n = Number(process.env.CARTOS_OUTBOUND_RPM ?? '60')
  return Number.isFinite(n) && n > 0 ? n : 60
}
