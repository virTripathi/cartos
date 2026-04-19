import { rateLimitPerMinute } from './env'

/** Simple per-key token bucket for outbound API throttling. */
export class MinuteRateLimiter {
  private readonly buckets = new Map<string, { tokens: number; resetAt: number }>()
  private readonly capacity: number

  constructor(capacityPerMinute?: number) {
    this.capacity = capacityPerMinute ?? rateLimitPerMinute()
  }

  async consume(key: string): Promise<void> {
    const now = Date.now()
    const windowMs = 60_000
    let b = this.buckets.get(key)
    if (!b || now >= b.resetAt) {
      b = { tokens: this.capacity, resetAt: now + windowMs }
      this.buckets.set(key, b)
    }
    if (b.tokens > 0) {
      b.tokens -= 1
      return
    }
    const wait = Math.max(0, b.resetAt - now)
    await new Promise((r) => setTimeout(r, wait))
    return this.consume(key)
  }
}
