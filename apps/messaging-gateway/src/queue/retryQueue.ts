type QueueJob<T> = {
  payload: T
  attempt: number
}

type Processor<T> = (payload: T, attempt: number) => Promise<void>
type FailureHandler<T> = (payload: T, attempt: number, error: unknown) => Promise<boolean>

export class RetryQueue<T> {
  private readonly pending: QueueJob<T>[] = []
  private isRunning = false

  constructor(
    private readonly processor: Processor<T>,
    private readonly onFailure: FailureHandler<T>,
    private readonly maxAttempts: number,
    private readonly backoffMs: number,
  ) {}

  enqueue(payload: T, attempt = 1): void {
    this.pending.push({ payload, attempt })
    if (!this.isRunning) {
      this.isRunning = true
      this.drain().catch(() => {
        this.isRunning = false
      })
    }
  }

  size(): number {
    return this.pending.length
  }

  private async drain(): Promise<void> {
    while (this.pending.length > 0) {
      const job = this.pending.shift()
      if (!job) {
        continue
      }

      try {
        await this.processor(job.payload, job.attempt)
      } catch (error) {
        const canRetry = job.attempt < this.maxAttempts
        if (canRetry) {
          await this.wait(this.backoffMs * job.attempt)
          this.pending.push({ payload: job.payload, attempt: job.attempt + 1 })
        } else {
          await this.onFailure(job.payload, job.attempt, error)
        }
      }
    }

    this.isRunning = false
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }
}
