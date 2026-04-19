import type { InboundMessage, MessageLifecycleStatus, MessageRecord, OutboundMessage } from '@cartos/shared-types'

type Summary = {
  total: number
  byStatus: Record<MessageLifecycleStatus, number>
  deadLetter: number
}

const statusOrder: MessageLifecycleStatus[] = [
  'queued',
  'sending',
  'sent',
  'delivered',
  'failed',
  'dead_letter',
  'received',
  'routed',
]

const nowIso = () => new Date().toISOString()

export class MessageStore {
  private readonly records = new Map<string, MessageRecord>()
  private readonly idempotencyIndex = new Map<string, string>()
  private readonly providerIndex = new Map<string, string>()
  private readonly dlq = new Set<string>()

  createOutbound(messageId: string, payload: OutboundMessage): MessageRecord {
    const timestamp = nowIso()
    const record: MessageRecord = {
      messageId,
      idempotencyKey: payload.idempotencyKey,
      direction: 'outbound',
      channel: payload.channel,
      to: payload.to,
      subject: payload.subject,
      body: payload.body,
      metadata: payload.metadata ?? {},
      status: 'queued',
      attempts: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    }

    this.records.set(messageId, record)
    if (payload.idempotencyKey) {
      this.idempotencyIndex.set(payload.idempotencyKey, messageId)
    }
    return record
  }

  createInbound(messageId: string, payload: InboundMessage): MessageRecord {
    const timestamp = payload.receivedAt ?? nowIso()
    const record: MessageRecord = {
      messageId,
      direction: 'inbound',
      channel: payload.channel,
      from: payload.from,
      to: payload.to,
      body: payload.body,
      metadata: payload.metadata ?? {},
      providerMessageId: payload.providerMessageId,
      status: 'received',
      attempts: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    }

    this.records.set(messageId, record)
    if (payload.providerMessageId) {
      this.providerIndex.set(payload.providerMessageId, messageId)
    }
    return record
  }

  getByIdempotency(idempotencyKey: string): MessageRecord | undefined {
    const messageId = this.idempotencyIndex.get(idempotencyKey)
    return messageId ? this.records.get(messageId) : undefined
  }

  getByProviderMessageId(providerMessageId: string): MessageRecord | undefined {
    const messageId = this.providerIndex.get(providerMessageId)
    return messageId ? this.records.get(messageId) : undefined
  }

  get(messageId: string): MessageRecord | undefined {
    return this.records.get(messageId)
  }

  list(): MessageRecord[] {
    return [...this.records.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  listDeadLetters(): MessageRecord[] {
    return [...this.dlq]
      .map((messageId) => this.records.get(messageId))
      .filter((record): record is MessageRecord => Boolean(record))
  }

  markStatus(messageId: string, status: MessageLifecycleStatus, update?: Partial<MessageRecord>): MessageRecord | undefined {
    const existing = this.records.get(messageId)
    if (!existing) {
      return undefined
    }

    const merged: MessageRecord = {
      ...existing,
      ...update,
      status,
      updatedAt: nowIso(),
    }
    this.records.set(messageId, merged)

    if (merged.providerMessageId) {
      this.providerIndex.set(merged.providerMessageId, merged.messageId)
    }

    if (status === 'dead_letter') {
      this.dlq.add(messageId)
    } else if (status !== 'failed') {
      this.dlq.delete(messageId)
    }

    return merged
  }

  bumpAttempts(messageId: string): MessageRecord | undefined {
    const existing = this.records.get(messageId)
    if (!existing) {
      return undefined
    }
    const updated: MessageRecord = { ...existing, attempts: existing.attempts + 1, updatedAt: nowIso() }
    this.records.set(messageId, updated)
    return updated
  }

  summary(): Summary {
    const byStatus = statusOrder.reduce(
      (acc, status) => {
        acc[status] = 0
        return acc
      },
      {} as Record<MessageLifecycleStatus, number>,
    )

    for (const record of this.records.values()) {
      byStatus[record.status] += 1
    }

    return {
      total: this.records.size,
      byStatus,
      deadLetter: this.dlq.size,
    }
  }
}
