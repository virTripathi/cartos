import { Queue, Worker, type Job } from 'bullmq'
import Redis from 'ioredis'
import { insertDeadLetter } from '../db/deadLetter'
import { markScheduledDone, markScheduledFailed } from '../db/scheduler'
import { marketingWorkerEnabled, redisUrl } from '../env'
import { bump } from '../metrics'
import { processCommerceEventSafe } from '../pipeline/processCommerceEvent'
import { cartosLog } from '../structured-log'

const QUEUE_NAME = 'cartos-commerce-events'

let sharedConnection: Redis | undefined
let commerceQueue: Queue | undefined
let commerceWorker: Worker | undefined

function getRedis(): Redis | undefined {
  const url = redisUrl()
  if (!url) return undefined
  if (!sharedConnection) {
    sharedConnection = new Redis(url, { maxRetriesPerRequest: null })
  }
  return sharedConnection
}

export function getCommerceEventQueue(): Queue | undefined {
  const conn = getRedis()
  if (!conn) return undefined
  if (!commerceQueue) {
    commerceQueue = new Queue(QUEUE_NAME, { connection: conn })
  }
  return commerceQueue
}

export async function enqueueCommerceEventJob(payload: unknown): Promise<void> {
  const q = getCommerceEventQueue()
  if (!q) {
    await processCommerceEventSafe(payload)
    return
  }
  await q.add(
    'commerce',
    payload,
    {
      attempts: 5,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 1000,
      removeOnFail: false,
    },
  )
}

export async function scheduleCommerceEventJob(params: {
  runAt: Date
  scheduleId: string
  event: unknown
}): Promise<void> {
  const q = getCommerceEventQueue()
  if (!q) {
    throw new Error('REDIS_URL is required for scheduled commerce jobs')
  }
  const delay = Math.max(0, params.runAt.getTime() - Date.now())
  await q.add(
    'scheduledCommerce',
    { scheduleId: params.scheduleId, event: params.event },
    {
      delay,
      attempts: 5,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 1000,
      removeOnFail: false,
    },
  )
}

async function onFinalFailure(job: Job | undefined, err: Error): Promise<void> {
  bump('deadLettered')
  cartosLog('error', 'commerce_job_dead_lettered', { jobId: job?.id, err: err.message })
  try {
    await insertDeadLetter({
      queueName: QUEUE_NAME,
      jobId: job?.id != null ? String(job.id) : undefined,
      payload: job?.data,
      error: err.message,
    })
  } catch (e) {
    cartosLog('error', 'dead_letter_insert_failed', { err: String(e) })
  }
}

export function startCommerceEventWorker(): void {
  if (!marketingWorkerEnabled()) {
    cartosLog('info', 'commerce_worker_disabled')
    return
  }
  const conn = getRedis()
  if (!conn) {
    cartosLog('warn', 'commerce_worker_no_redis')
    return
  }
  if (commerceWorker) return

  commerceWorker = new Worker(
    QUEUE_NAME,
    async (job) => {
      if (job.name === 'scheduledCommerce') {
        const data = job.data as { scheduleId: string; event: unknown }
        await processCommerceEventSafe(data.event)
        await markScheduledDone(data.scheduleId)
        return
      }
      await processCommerceEventSafe(job.data)
    },
    { connection: conn.duplicate() },
  )

  commerceWorker.on('failed', (job, err) => {
    const attempts = job?.opts.attempts ?? 1
    const made = job?.attemptsMade ?? 0
    if (job && made >= attempts) {
      if (job.name === 'scheduledCommerce') {
        const sid = (job.data as { scheduleId?: string }).scheduleId
        if (sid) void markScheduledFailed(sid)
      }
      void onFinalFailure(job, err)
    }
  })

  cartosLog('info', 'commerce_worker_started', { queue: QUEUE_NAME })
}
