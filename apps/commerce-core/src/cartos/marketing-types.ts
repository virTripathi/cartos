export type MarketingContent = {
  headline: string
  body: string
  cta: string
  bullets: string[]
  hashtags: string[]
}

export function isMarketingContent(x: unknown): x is MarketingContent {
  if (!x || typeof x !== 'object') return false
  const o = x as Record<string, unknown>
  return (
    typeof o.headline === 'string' &&
    typeof o.body === 'string' &&
    typeof o.cta === 'string' &&
    Array.isArray(o.bullets) &&
    o.bullets.every((b) => typeof b === 'string') &&
    Array.isArray(o.hashtags) &&
    o.hashtags.every((h) => typeof h === 'string')
  )
}
