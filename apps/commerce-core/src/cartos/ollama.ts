import { structuredMarketingJsonPrompt, type CampaignIntent, type Tone } from '@cartos/ai-prompts'
import { ollamaHost, ollamaModel } from './env'
import type { MarketingContent } from './marketing-types'
import { isMarketingContent } from './marketing-types'
import { cartosLog } from './structured-log'

function stubMarketing(summary: string): MarketingContent {
  return {
    headline: 'New in your store',
    body: summary.slice(0, 400),
    cta: 'Shop now',
    bullets: ['Fresh catalog update', 'Limited-time visibility', 'Share with your audience'],
    hashtags: ['cartos', 'commerce'],
  }
}

function tryParseJsonObject(text: string): unknown {
  const trimmed = text.trim()
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return undefined
  const slice = trimmed.slice(start, end + 1)
  try {
    return JSON.parse(slice) as unknown
  } catch {
    return undefined
  }
}

export async function generateMarketingWithOllama(params: {
  productSummary: string
  intent: CampaignIntent
  tone: Tone
}): Promise<MarketingContent> {
  const host = ollamaHost()
  const model = ollamaModel()
  const prompt = structuredMarketingJsonPrompt({
    productSummary: params.productSummary,
    intent: params.intent,
    tone: params.tone,
  })

  if (process.env.CARTOS_SKIP_OLLAMA === '1') {
    return stubMarketing(params.productSummary)
  }

  try {
    const resp = await fetch(`${host}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: { temperature: 0.4 },
      }),
      signal: AbortSignal.timeout(120_000),
    })
    if (!resp.ok) {
      const t = await resp.text().catch(() => '')
      cartosLog('warn', 'ollama_http_error', { status: resp.status, body: t.slice(0, 500) })
      return stubMarketing(params.productSummary)
    }
    const raw = (await resp.json()) as { response?: string }
    const parsed = raw.response ? tryParseJsonObject(raw.response) : undefined
    if (isMarketingContent(parsed)) return parsed
    cartosLog('warn', 'ollama_parse_fallback')
    return stubMarketing(params.productSummary)
  } catch (e) {
    cartosLog('warn', 'ollama_request_failed', { err: String(e) })
    return stubMarketing(params.productSummary)
  }
}
