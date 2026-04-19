import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common'
import Redis from 'ioredis'

@Injectable()
export class IdempotencyService implements OnModuleDestroy {
  private readonly logger = new Logger(IdempotencyService.name)
  private readonly client: Redis

  constructor() {
    this.client = new Redis({
      host: process.env.REDIS_HOST ?? '127.0.0.1',
      port: Number(process.env.REDIS_PORT ?? 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    })
  }

  async reserve(key: string, ttlSeconds: number): Promise<boolean> {
    const normalizedTtl = Number.isFinite(ttlSeconds) && ttlSeconds > 0 ? Math.floor(ttlSeconds) : 3600

    try {
      if (this.client.status === 'wait') {
        await this.client.connect()
      }

      const result = await this.client.set(this.scopeKey(key), '1', 'EX', normalizedTtl, 'NX')
      return result === 'OK'
    } catch (error) {
      this.logger.warn(`Failed idempotency reservation for key "${key}": ${String(error)}`)
      return true
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status === 'end') return
    await this.client.quit()
  }

  private scopeKey(key: string): string {
    return `cartos:event-engine:idempotency:${key}`
  }
}
