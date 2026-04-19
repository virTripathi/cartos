import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common'
import Redis from 'ioredis'
import type { WorkflowHistoryEntry } from './types'

@Injectable()
export class WorkflowHistoryService implements OnModuleDestroy {
  private readonly logger = new Logger(WorkflowHistoryService.name)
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

  async append(executionId: string, entry: WorkflowHistoryEntry): Promise<void> {
    const ttlSeconds = Number(process.env.WORKFLOW_HISTORY_TTL_SECONDS ?? 604800)
    const trimLength = Number(process.env.WORKFLOW_HISTORY_MAX_ITEMS ?? 500)

    try {
      await this.ensureConnected()
      const key = this.key(executionId)

      await this.client
        .multi()
        .rpush(key, JSON.stringify(entry))
        .ltrim(key, Math.max(trimLength * -1, -10_000), -1)
        .expire(key, Number.isFinite(ttlSeconds) && ttlSeconds > 0 ? Math.floor(ttlSeconds) : 604800)
        .exec()
    } catch (error) {
      this.logger.warn(`Failed to write workflow history for "${executionId}": ${String(error)}`)
    }
  }

  async get(executionId: string): Promise<WorkflowHistoryEntry[]> {
    try {
      await this.ensureConnected()
      const rawItems = await this.client.lrange(this.key(executionId), 0, -1)
      return rawItems
        .map((item) => {
          try {
            return JSON.parse(item) as WorkflowHistoryEntry
          } catch {
            return null
          }
        })
        .filter((item): item is WorkflowHistoryEntry => item !== null)
    } catch (error) {
      this.logger.warn(`Failed to read workflow history for "${executionId}": ${String(error)}`)
      return []
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status === 'end') return
    await this.client.quit()
  }

  private async ensureConnected(): Promise<void> {
    if (this.client.status === 'wait') {
      await this.client.connect()
    }
  }

  private key(executionId: string): string {
    return `cartos:event-engine:workflow-history:${executionId}`
  }
}
