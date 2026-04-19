import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { insertScheduledCampaign } from '../../../../cartos/db/scheduler'
import { scheduleCommerceEventJob } from '../../../../cartos/queues/commerceQueue'

export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const body = (req.body ?? {}) as { runAt?: string; event?: unknown; dedupeKey?: string }
  if (!body.runAt || !body.event) {
    res.status(400).json({ message: 'runAt and event are required' })
    return
  }
  const runAt = new Date(body.runAt)
  if (Number.isNaN(runAt.getTime())) {
    res.status(400).json({ message: 'runAt must be a valid ISO date' })
    return
  }
  try {
    const row = await insertScheduledCampaign({
      runAt,
      dedupeKey: body.dedupeKey,
      payload: body.event,
    })
    await scheduleCommerceEventJob({ runAt, scheduleId: row.id, event: body.event })
    res.status(201).json({ id: row.id, runAt: runAt.toISOString() })
  } catch (e) {
    res.status(503).json({ message: String(e) })
  }
}
