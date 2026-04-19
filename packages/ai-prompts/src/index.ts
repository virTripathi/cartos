export const PROMPT_VERSION = '2026-04-19'

export type CampaignIntent = 'launch' | 'discount' | 'feature_highlight' | 'variant_update'

export type Tone = 'professional' | 'friendly' | 'bold'

export function marketingStrategyPrompt(productSummary: string): string {
  return [
    'You are a senior growth marketer for CartOS.',
    'Propose a concise multi-channel launch plan (bullets): goals, segments, cadence, KPIs.',
    'Keep it practical and under 200 words.',
    '',
    'Product context:',
    productSummary,
  ].join('\n')
}

export function generateMessagePrompt(channel: string, intent: string): string {
  return [
    `Write a short outbound message for channel: ${channel}.`,
    `Intent: ${intent}.`,
    'Tone: helpful, on-brand, no emojis unless natural for the channel.',
    'Max 600 characters.',
  ].join('\n')
}

/** Structured JSON marketing payload for commerce events (Ollama / LLM output). */
export function structuredMarketingJsonPrompt(params: {
  productSummary: string
  intent: CampaignIntent
  tone: Tone
}): string {
  const { productSummary, intent, tone } = params
  return [
    'You are a commerce marketing copywriter for CartOS.',
    `Campaign intent: ${intent}.`,
    `Tone: ${tone}.`,
    'Return a single JSON object only (no markdown fences) with keys:',
    '{"headline": string, "body": string, "cta": string, "bullets": string[], "hashtags": string[]}',
    'Constraints: headline <= 90 chars, body <= 400 chars, cta <= 80 chars, 3-5 bullets, 0-4 hashtags.',
    '',
    'Product / event context:',
    productSummary,
  ].join('\n')
}

export function toneFromSegmentName(segmentName: string | undefined): Tone {
  if (!segmentName) return 'professional'
  const n = segmentName.toLowerCase()
  if (n.includes('vip') || n.includes('power')) return 'bold'
  if (n.includes('trial') || n.includes('welcome')) return 'friendly'
  return 'professional'
}
