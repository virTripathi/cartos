import type { SubscriberArgs, SubscriberConfig } from '@medusajs/medusa'
import { enqueueCommerceEventJob } from '../cartos/queues/commerceQueue'

type VariantCreatedPayload = {
  id: string
  product_id?: string
  sku?: string | null
  title?: string | null
}

export default async function variantCreatedSubscriber({
  event,
  container,
}: SubscriberArgs<VariantCreatedPayload>) {
  const logger = container.resolve('logger')
  const data = event.data

  await enqueueCommerceEventJob({
    type: 'variant.created',
    source: 'commerce-core',
    occurredAt: new Date().toISOString(),
    data: {
      id: data.id,
      productId: data.product_id ?? 'unknown',
      sku: data.sku ?? undefined,
      title: data.title ?? undefined,
    },
  })

  logger.info(`[cartos] emitted variant.created for ${data.id}`)
}

export const config: SubscriberConfig = {
  event: 'product-variant.created',
}
