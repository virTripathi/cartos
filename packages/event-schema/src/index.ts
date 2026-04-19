import { z } from 'zod'

/** Variant snapshot carried on product events */
export const eventVariantSchema = z.object({
  id: z.string(),
  sku: z.string().optional(),
  title: z.string().optional(),
})

export const productCreatedDataSchema = z.object({
  id: z.string(),
  title: z.string(),
  variants: z.array(eventVariantSchema).default([]),
})

export const variantCreatedDataSchema = z.object({
  id: z.string(),
  productId: z.string(),
  sku: z.string().optional(),
  title: z.string().optional(),
})

const cartEventMetadataSchema = {
  source: z.string().default('commerce-core'),
  eventId: z.string().min(1).optional(),
  idempotencyKey: z.string().min(1).optional(),
  occurredAt: z.string().datetime().optional(),
} as const

export const productCreatedEventSchema = z.object({
  type: z.literal('product.created'),
  ...cartEventMetadataSchema,
  data: productCreatedDataSchema,
})

export const variantCreatedEventSchema = z.object({
  type: z.literal('variant.created'),
  ...cartEventMetadataSchema,
  data: variantCreatedDataSchema,
})

export const cartEventSchema = z.discriminatedUnion('type', [
  productCreatedEventSchema,
  variantCreatedEventSchema,
])

export type EventVariant = z.infer<typeof eventVariantSchema>
export type ProductCreatedData = z.infer<typeof productCreatedDataSchema>
export type VariantCreatedData = z.infer<typeof variantCreatedDataSchema>
export type ProductCreatedEvent = z.infer<typeof productCreatedEventSchema>
export type VariantCreatedEvent = z.infer<typeof variantCreatedEventSchema>
export type CartEvent = z.infer<typeof cartEventSchema>

export function parseCartEvent(input: unknown): CartEvent {
  return cartEventSchema.parse(input)
}

export function safeParseCartEvent(input: unknown) {
  return cartEventSchema.safeParse(input)
}
