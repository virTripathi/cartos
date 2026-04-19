import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { getCampaignById } from '../../../../cartos/db/campaigns'

export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const id = req.params.id
  if (!id) {
    res.status(400).json({ message: 'missing id' })
    return
  }
  const row = await getCampaignById(id)
  if (!row) {
    res.status(404).json({ message: 'not found' })
    return
  }
  res.status(200).json({ campaign: row })
}
