const hits = new Map<string, { n: number; reset: number }>()

export function assertMcpRateLimit(ip: string, maxPerMinute: number): boolean {
  const now = Date.now()
  const windowMs = 60_000
  let b = hits.get(ip)
  if (!b || now > b.reset) {
    b = { n: 0, reset: now + windowMs }
    hits.set(ip, b)
  }
  if (b.n >= maxPerMinute) return false
  b.n += 1
  return true
}
