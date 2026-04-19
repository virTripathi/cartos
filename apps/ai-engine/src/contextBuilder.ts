import axios from 'axios'
import { optionalEnv } from '@cartos/utils'
import type { CartEvent } from '@cartos/event-schema'
import { campaignContextSchema, type CampaignContext } from './domain'

type CacheEntry = {
  expiresAt: number
  value: CampaignContext
}

export class ContextBuilder {
  private readonly cacheTtlMs: number
  private readonly cache = new Map<string, CacheEntry>()

  constructor() {
    this.cacheTtlMs = Number(optionalEnv('AI_CONTEXT_CACHE_TTL_MS', '45000'))
  }

  async build(event: CartEvent, segment: string | undefined, campaignHistory: string[]): Promise<CampaignContext> {
    const key = `${event.type}:${event.data.id}:${segment ?? 'general'}`
    const existing = this.cache.get(key)
    if (existing && existing.expiresAt > Date.now()) {
      return existing.value
    }

    const segmentHints = await this.loadSegmentHints(segment)
    const context = campaignContextSchema.parse({
      productSummary: productSummaryFromEvent(event),
      productId: event.type === 'product.created' ? event.data.id : event.data.productId,
      segment,
      locale: 'en-US',
      campaignHistory,
      segmentHints,
    })

    this.cache.set(key, { expiresAt: Date.now() + this.cacheTtlMs, value: context })
    return context
  }

  private async loadSegmentHints(segment: string | undefined): Promise<string[]> {
    if (!segment) return []

    const baseUrl = optionalEnv('COMMERCE_CORE_BASE_URL', 'http://127.0.0.1:9000').replace(/\/$/, '')
    try {
      const resp = await axios.get(`${baseUrl}/__cartos/segments`, { timeout: 3000 })
      const data = resp.data as { items?: Array<{ name?: string; rules?: unknown }> } | undefined
      const match = data?.items?.find((entry) => entry.name?.toLowerCase() === segment.toLowerCase())
      if (!match) return []

      const hints: string[] = []
      if (typeof match.rules === 'object' && match.rules !== null) {
        hints.push(`rules:${JSON.stringify(match.rules).slice(0, 140)}`)
      }
      hints.push(`segment:${match.name ?? segment}`)
      return hints
    } catch {
      return []
    }
  }
}

function productSummaryFromEvent(event: CartEvent): string {
  if (event.type === 'product.created') {
    return `${event.data.title} (${event.data.id}) with ${event.data.variants.length} variants`
  }
  const title = event.data.title ?? event.data.sku ?? event.data.id
  return `${title} for product ${event.data.productId}`
}

