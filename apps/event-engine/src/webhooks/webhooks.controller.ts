import { BadRequestException, Body, Controller, HttpCode, Post } from '@nestjs/common'
import { InjectQueue } from '@nestjs/bullmq'
import type { Queue } from 'bullmq'
import type { CartEvent } from '@cartos/event-schema'
import { safeParseCartEvent } from '@cartos/event-schema'
import { CART_EVENTS_QUEUE } from '../queue/cart-events.constants'
import { IdempotencyService } from '../idempotency/idempotency.service'

@Controller('webhooks')
export class WebhooksController {
  constructor(
    @InjectQueue(CART_EVENTS_QUEUE) private readonly cartEvents: Queue,
    private readonly idempotency: IdempotencyService
  ) {}

  @Post('commerce')
  @HttpCode(202)
  async ingestCommerce(@Body() body: unknown) {
    const parsed = safeParseCartEvent(body)
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid commerce event payload',
        issues: parsed.error.flatten(),
      })
    }

    const event = parsed.data
    const idempotencyKey = this.resolveIdempotencyKey(event)
    const dedupeWindowSeconds = Number(process.env.EVENT_DEDUPE_WINDOW_SECONDS ?? 3600)
    const accepted = await this.idempotency.reserve(idempotencyKey, dedupeWindowSeconds)

    if (!accepted) {
      return { accepted: true, duplicate: true, type: event.type, idempotencyKey }
    }

    await this.cartEvents.add(
      'process',
      { event, idempotencyKey },
      { jobId: idempotencyKey, removeOnComplete: 1000, removeOnFail: 5000 }
    )

    return { accepted: true, duplicate: false, type: event.type, idempotencyKey }
  }

  private resolveIdempotencyKey(event: CartEvent): string {
    if (event.idempotencyKey) return event.idempotencyKey
    if (event.eventId) return event.eventId

    if (event.type === 'product.created') {
      return `${event.source}:${event.type}:${event.data.id}`
    }

    return `${event.source}:${event.type}:${event.data.productId}:${event.data.id}`
  }
}
