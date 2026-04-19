import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { Modules } from '@medusajs/framework/utils'

type ProductModule = {
  listAndCountProducts: (
    filters?: Record<string, unknown>,
    config?: { take?: number; order?: Record<string, string> },
  ) => Promise<[Array<Record<string, unknown>>, number]>
  createProducts: (data: Array<{ title: string; handle?: string }>) => Promise<Array<{ id: string; title: string; handle: string }>>
}

export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const take = Math.min(100, Math.max(1, Number(req.query.take ?? 20)))
  const pm = req.scope.resolve(Modules.PRODUCT) as unknown as ProductModule
  const [rows, count] = await pm.listAndCountProducts(
    {},
    { take, order: { created_at: 'DESC' } as Record<string, string> },
  )
  res.status(200).json({ items: rows, count })
}

export async function POST(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const body = (req.body ?? {}) as { title?: string; handle?: string }
  if (!body.title || typeof body.title !== 'string') {
    res.status(400).json({ message: 'title is required' })
    return
  }
  const pm = req.scope.resolve(Modules.PRODUCT) as unknown as ProductModule
  const created = await pm.createProducts([{ title: body.title, handle: body.handle }])
  const p = created[0]
  res.status(201).json({ id: p.id, title: p.title, handle: p.handle })
}
