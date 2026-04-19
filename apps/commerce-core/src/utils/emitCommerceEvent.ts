export async function emitCommerceEvent(payload: unknown): Promise<void> {
  const base = process.env.EVENT_ENGINE_URL?.trim()
  if (!base) {
    return
  }
  const url = `${base.replace(/\/$/, '')}/webhooks/commerce`

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })

  if (!resp.ok) {
    const text = await resp.text().catch(() => '')
    throw new Error(`Failed to emit commerce event (${resp.status}): ${text}`)
  }
}
