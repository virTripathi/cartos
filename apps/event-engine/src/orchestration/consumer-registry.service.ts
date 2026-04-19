import { Injectable } from '@nestjs/common'
import axios from 'axios'
import { UnrecoverableError } from 'bullmq'
import { optionalEnv } from '@cartos/utils'
import type { CartEvent } from '@cartos/event-schema'
import type { EventConsumer } from './event-consumer.interface'
import type { WorkflowExecutionContext } from './types'

type HttpConsumerConfig = {
  name: string
  endpoint: string
}

@Injectable()
export class ConsumerRegistryService {
  private readonly consumers = new Map<string, EventConsumer>()

  constructor() {
    this.register(this.createAiEngineConsumer())
    for (const config of this.loadHttpConsumers()) {
      this.register(this.createHttpConsumer(config))
    }
  }

  register(consumer: EventConsumer): void {
    this.consumers.set(consumer.name, consumer)
  }

  unregister(name: string): void {
    this.consumers.delete(name)
  }

  async dispatch(name: string, event: CartEvent, context: WorkflowExecutionContext): Promise<void> {
    const consumer = this.consumers.get(name)
    if (!consumer) {
      throw new UnrecoverableError(`Unknown event consumer "${name}".`)
    }
    await consumer.dispatch(event, context)
  }

  list(): string[] {
    return Array.from(this.consumers.keys())
  }

  private createAiEngineConsumer(): EventConsumer {
    const aiEngineUrl = optionalEnv('AI_ENGINE_URL', 'http://127.0.0.1:3002')
    const endpoint = `${aiEngineUrl.replace(/\/$/, '')}/internal/process`
    return this.createHttpConsumer({ name: 'ai-engine', endpoint })
  }

  private createHttpConsumer(config: HttpConsumerConfig): EventConsumer {
    return {
      name: config.name,
      dispatch: async (event, context) => {
        try {
          await axios.post(
            config.endpoint,
            { event, executionId: context.executionId, idempotencyKey: context.idempotencyKey },
            {
              timeout: 30_000,
              headers: {
                'content-type': 'application/json',
                ...(context.idempotencyKey ? { 'x-cartos-idempotency-key': context.idempotencyKey } : {}),
              },
            }
          )
        } catch (error) {
          if (axios.isAxiosError(error) && error.response && error.response.status >= 400 && error.response.status < 500) {
            throw new UnrecoverableError(
              `Consumer "${config.name}" rejected event with status ${error.response.status}; retries skipped.`
            )
          }
          throw error
        }
      },
    }
  }

  private loadHttpConsumers(): HttpConsumerConfig[] {
    const raw = process.env.EVENT_HTTP_CONSUMERS_JSON
    if (!raw) return []

    try {
      const parsed = JSON.parse(raw) as HttpConsumerConfig[]
      return parsed.filter(
        (item) =>
          typeof item.name === 'string' &&
          item.name.length > 0 &&
          typeof item.endpoint === 'string' &&
          item.endpoint.length > 0
      )
    } catch {
      return []
    }
  }
}
