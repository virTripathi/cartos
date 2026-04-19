import type { SubscriberArgs, SubscriberConfig } from '@medusajs/medusa'
import { Modules } from '@medusajs/framework/utils'
import { enqueueCommerceEventJob } from '../cartos/queues/commerceQueue'

export default async function productCreatedSubscriber({ event, container }: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve('logger')

  const productModuleService = container.resolve(Modules.PRODUCT) as {
    retrieveProduct: (
      id: string,
      config?: { relations?: string[] },
    ) => Promise<{
      id: string
      title: string
      variants?: Array<{ id: string; sku?: string | null; title?: string | null }>
    }>
  }

  const product = await productModuleService.retrieveProduct(event.data.id, {
    relations: ['variants'],
  })

  await enqueueCommerceEventJob({
    type: 'product.created',
    source: 'commerce-core',
    occurredAt: new Date().toISOString(),
    data: {
      id: product.id,
      title: product.title,
      variants: (product.variants ?? []).map((v) => ({
        id: v.id,
        sku: v.sku ?? undefined,
        title: v.title ?? undefined,
      })),
    },
  })

  logger.info(`[cartos] emitted product.created for ${product.id}`)
}

export const config: SubscriberConfig = {
  event: 'product.created',
}
