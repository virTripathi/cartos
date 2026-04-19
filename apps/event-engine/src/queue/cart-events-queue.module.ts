import { Module } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { CartEventProcessor } from '../workers/cart-event.processor'
import { CART_EVENTS_QUEUE } from './cart-events.constants'
import { OrchestrationModule } from '../orchestration/orchestration.module'

@Module({
  imports: [
    OrchestrationModule,
    BullModule.registerQueue({
      name: CART_EVENTS_QUEUE,
      defaultJobOptions: {
        attempts: Number(process.env.CART_EVENTS_QUEUE_ATTEMPTS ?? 5),
        backoff: {
          type: 'exponential',
          delay: Number(process.env.CART_EVENTS_QUEUE_BACKOFF_MS ?? 2000),
        },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    }),
  ],
  providers: [CartEventProcessor],
  exports: [BullModule],
})
export class CartEventsQueueModule {}
