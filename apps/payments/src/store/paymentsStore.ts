import { randomUUID } from 'node:crypto'
import type { PaymentStatus, TransactionRecord, UsageEvent } from '../domain'

type TransactionFilter = {
  userId?: string
  campaignId?: string
  productId?: string
  status?: PaymentStatus
  limit?: number
}

const nowIso = () => new Date().toISOString()

export class PaymentsStore {
  private readonly transactions = new Map<string, TransactionRecord>()
  private readonly idempotencyIndex = new Map<string, string>()
  private readonly stripeIntentIndex = new Map<string, string>()
  private readonly stripeSessionIndex = new Map<string, string>()
  private readonly stripePaymentLinkIndex = new Map<string, string>()
  private readonly processedWebhookEvents = new Set<string>()
  private readonly usageEvents = new Map<string, UsageEvent>()

  createTransaction(
    input: Omit<TransactionRecord, 'transactionId' | 'createdAt' | 'updatedAt' | 'refundedAmount'> & {
      transactionId?: string
      refundedAmount?: number
      idempotencyKey?: string
    },
  ): TransactionRecord {
    const timestamp = nowIso()
    const transactionId = input.transactionId ?? `txn_${randomUUID()}`
    const record: TransactionRecord = {
      ...input,
      transactionId,
      refundedAmount: input.refundedAmount ?? 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    }

    this.transactions.set(transactionId, record)
    if (input.idempotencyKey) {
      this.idempotencyIndex.set(input.idempotencyKey, transactionId)
    }
    this.indexTransaction(record)
    return record
  }

  getTransactionByIdempotencyKey(idempotencyKey: string): TransactionRecord | undefined {
    const transactionId = this.idempotencyIndex.get(idempotencyKey)
    return transactionId ? this.transactions.get(transactionId) : undefined
  }

  getTransactionById(transactionId: string): TransactionRecord | undefined {
    return this.transactions.get(transactionId)
  }

  getTransactionByStripePaymentIntentId(paymentIntentId: string): TransactionRecord | undefined {
    const transactionId = this.stripeIntentIndex.get(paymentIntentId)
    return transactionId ? this.transactions.get(transactionId) : undefined
  }

  getTransactionByStripeCheckoutSessionId(checkoutSessionId: string): TransactionRecord | undefined {
    const transactionId = this.stripeSessionIndex.get(checkoutSessionId)
    return transactionId ? this.transactions.get(transactionId) : undefined
  }

  getTransactionByStripePaymentLinkId(paymentLinkId: string): TransactionRecord | undefined {
    const transactionId = this.stripePaymentLinkIndex.get(paymentLinkId)
    return transactionId ? this.transactions.get(transactionId) : undefined
  }

  listTransactions(filter: TransactionFilter): TransactionRecord[] {
    const limit = filter.limit && filter.limit > 0 ? filter.limit : 100
    return [...this.transactions.values()]
      .filter((transaction) => (filter.userId ? transaction.userId === filter.userId : true))
      .filter((transaction) => (filter.campaignId ? transaction.campaignId === filter.campaignId : true))
      .filter((transaction) => (filter.productId ? transaction.productId === filter.productId : true))
      .filter((transaction) => (filter.status ? transaction.status === filter.status : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
  }

  updateTransaction(transactionId: string, update: Partial<TransactionRecord>): TransactionRecord | undefined {
    const existing = this.transactions.get(transactionId)
    if (!existing) {
      return undefined
    }

    const next: TransactionRecord = {
      ...existing,
      ...update,
      transactionId: existing.transactionId,
      createdAt: existing.createdAt,
      updatedAt: nowIso(),
    }
    this.transactions.set(transactionId, next)
    this.indexTransaction(next)
    return next
  }

  markWebhookEventProcessed(eventId: string): boolean {
    if (this.processedWebhookEvents.has(eventId)) {
      return false
    }
    this.processedWebhookEvents.add(eventId)
    return true
  }

  createUsageEvent(input: Omit<UsageEvent, 'usageEventId' | 'createdAt'> & { usageEventId?: string }): UsageEvent {
    const usageEventId = input.usageEventId ?? `usage_${randomUUID()}`
    const record: UsageEvent = {
      ...input,
      usageEventId,
      createdAt: nowIso(),
    }
    this.usageEvents.set(usageEventId, record)
    return record
  }

  listUsageEvents(includeSynced: boolean): UsageEvent[] {
    return [...this.usageEvents.values()]
      .filter((event) => (includeSynced ? true : !event.syncedAt))
      .sort((a, b) => b.timestamp - a.timestamp)
  }

  markUsageEventSynced(usageEventId: string): UsageEvent | undefined {
    const existing = this.usageEvents.get(usageEventId)
    if (!existing) {
      return undefined
    }
    const next: UsageEvent = { ...existing, syncedAt: nowIso() }
    this.usageEvents.set(usageEventId, next)
    return next
  }

  getUsageSummary(): { totalEvents: number; pendingEvents: number; totalUnits: number; totalBillableUnits: number } {
    let pendingEvents = 0
    let totalUnits = 0
    let totalBillableUnits = 0
    for (const event of this.usageEvents.values()) {
      totalUnits += event.units
      totalBillableUnits += event.billableUnits
      if (!event.syncedAt) {
        pendingEvents += 1
      }
    }

    return {
      totalEvents: this.usageEvents.size,
      pendingEvents,
      totalUnits,
      totalBillableUnits,
    }
  }

  private indexTransaction(record: TransactionRecord): void {
    if (record.stripePaymentIntentId) {
      this.stripeIntentIndex.set(record.stripePaymentIntentId, record.transactionId)
    }
    if (record.stripeCheckoutSessionId) {
      this.stripeSessionIndex.set(record.stripeCheckoutSessionId, record.transactionId)
    }
    if (record.stripePaymentLinkId) {
      this.stripePaymentLinkIndex.set(record.stripePaymentLinkId, record.transactionId)
    }
  }
}

