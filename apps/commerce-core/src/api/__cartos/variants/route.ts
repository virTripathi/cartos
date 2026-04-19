import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http'
import { Modules } from '@medusajs/framework/utils'

type ProductModule = {
  listProductVariants: (
    filters: { product_id: string[] },
    config?: { take?: number },
  ) => Promise<Array<{ id: string; sku?: string | null; title?: string | null }>>
}

export async function GET(req: MedusaRequest, res: MedusaResponse): Promise<void> {
  const productId = typeof req.query.product_id === 'string' ? req.query.product_id : ''
  if (!productId) {
    res.status(400).json({ message: 'product_id query parameter is required' })
    return
  }
  const pm = req.scope.resolve(Modules.PRODUCT) as ProductModule
  const variants = await pm.listProductVariants({ product_id: [productId] }, { take: 200 })
  res.status(200).json({ productId, variants })
}
