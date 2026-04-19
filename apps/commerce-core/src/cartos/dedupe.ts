import type { CartEvent } from '@cartos/event-schema'

export function dedupeKeyForEvent(event: CartEvent): string {
  if (event.type === 'product.created') {
    return `product.created:${event.data.id}`
  }
  return `variant.created:${event.data.id}:${event.data.productId}`
}

export function eventSummary(event: CartEvent): string {
  if (event.type === 'product.created') {
    const v = (event.data.variants ?? [])
      .map((x) => x.sku || x.title || x.id)
      .filter(Boolean)
      .join(', ')
    return `Product "${event.data.title}" (${event.data.id}). Variants: ${v || 'none'}.`
  }
  return `Variant ${event.data.id} for product ${event.data.productId}. SKU=${event.data.sku ?? ''} Title=${event.data.title ?? ''}`
}
