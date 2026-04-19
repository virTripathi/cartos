import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { BullModule } from '@nestjs/bullmq'
import { WebhooksModule } from './webhooks/webhooks.module'
import { CartEventsQueueModule } from './queue/cart-events-queue.module'
import { CartosHealthController } from './cartos-health.controller'

@Module({
  controllers: [CartosHealthController],
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST ?? '127.0.0.1',
        port: Number(process.env.REDIS_PORT ?? 6379),
        password: process.env.REDIS_PASSWORD || undefined,
      },
    }),
    CartEventsQueueModule,
    WebhooksModule,
  ],
})
export class AppModule {}
