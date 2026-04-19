import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { metricsSnapshot } from '../../../cartos/metrics'

export async function GET(_req: MedusaRequest, res: MedusaResponse): Promise<void> {
  res.status(200).json({ ok: true, metrics: metricsSnapshot() })
}
