import { Module } from '@nestjs/common'
import { WebhooksController } from './webhooks.controller'
import { CartEventsQueueModule } from '../queue/cart-events-queue.module'
import { IdempotencyService } from '../idempotency/idempotency.service'

@Module({
  imports: [CartEventsQueueModule],
  controllers: [WebhooksController],
  providers: [IdempotencyService],
})
export class WebhooksModule {}
