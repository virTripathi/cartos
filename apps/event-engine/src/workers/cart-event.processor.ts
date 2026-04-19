import { Processor, WorkerHost } from '@nestjs/bullmq'
import type { Job } from 'bullmq'
import type { CartEvent } from '@cartos/event-schema'
import { CART_EVENTS_QUEUE } from '../queue/cart-events.constants'
import { OrchestrationService } from '../orchestration/orchestration.service'

type CartEventJob = { event: CartEvent; idempotencyKey?: string }

@Processor(CART_EVENTS_QUEUE)
export class CartEventProcessor extends WorkerHost {
  constructor(private readonly orchestration: OrchestrationService) {
    super()
  }

  async process(job: Job<CartEventJob, void, string>): Promise<void> {
    if (job.name !== 'process') return
    await this.orchestration.execute(job.data.event, {
      idempotencyKey: job.data.idempotencyKey,
      jobId: String(job.id ?? ''),
    })
  }
}
