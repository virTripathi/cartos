import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { addSegmentMember, createSegment, listSegments } from '../../../cartos/db/segments'

export async function GET(_req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const rows = await listSegments()
  res.status(200).json({ items: rows })
}

export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const body = (req.body ?? {}) as { name?: string; rules?: unknown; members?: string[] }
  if (!body.name || typeof body.name !== 'string') {
    res.status(400).json({ message: 'name is required' })
    return
  }
  const seg = await createSegment(body.name, body.rules ?? {})
  if (body.members?.length) {
    for (const m of body.members) {
      await addSegmentMember(seg.id, m)
    }
  }
  res.status(201).json({ segment: seg })
}
