import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { Modules } from '@medusajs/framework/utils'

type ProductModule = {
  retrieveProduct: (
    id: string,
    config?: { relations?: string[] },
  ) => Promise<{
    id: string
    title: string
    handle: string
    variants?: Array<{ id: string; sku?: string | null; title?: string | null }>
  }>
}

export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const id = req.params.id
  if (!id) {
    res.status(400).json({ message: 'missing id' })
    return
  }
  const pm = req.scope.resolve(Modules.PRODUCT) as ProductModule
  try {
    const product = await pm.retrieveProduct(id, { relations: ['variants'] })
    res.status(200).json({ product })
  } catch {
    res.status(404).json({ message: 'not found' })
  }
}
