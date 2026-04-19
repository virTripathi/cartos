import { randomUUID, timingSafeEqual, createHmac } from 'node:crypto'
import type { SendResult } from '@cartos/channel-clients'
import type { InboundMessage, MessageChannel, MessageRecord, OutboundMessage } from '@cartos/shared-types'
import { config } from '../config'
import { RetryQueue } from '../queue/retryQueue'
import { MessageStore } from '../store/messageStore'
import type { MessageSender } from './messageSender'

type QueuePayload = {
  messageId: string
}

export type InboundProcessingResult = {
  accepted: boolean
  messageId?: string
  reason?: string
}

export class GatewayService {
  private readonly queue: RetryQueue<QueuePayload>

  constructor(
    private readonly senders: Record<MessageChannel, MessageSender>,
    private readonly store: MessageStore,
  ) {
    this.queue = new RetryQueue<QueuePayload>(
      async ({ messageId }, attempt) => {
        const record = this.store.get(messageId)
        if (!record) {
          return
        }

        this.store.bumpAttempts(messageId)
        this.store.markStatus(messageId, 'sending')

        const sender = this.senders[record.channel]
        const result = await sender.send({
          messageId: record.messageId,
          channel: record.channel,
          to: record.to ?? '',
          subject: record.subject,
          body: record.body,
          metadata: record.metadata,
          idempotencyKey: record.idempotencyKey,
        })

        if (!result.ok) {
          throw new Error(result.error)
        }

        this.store.markStatus(messageId, 'sent', { providerMessageId: result.providerMessageId })
        if (record.channel !== 'email') {
          this.store.markStatus(messageId, 'delivered', { providerMessageId: result.providerMessageId })
        }

        // Emit light-weight logs for queue observability.
        if (attempt > 1) {
          console.log(`message ${messageId} succeeded after retry #${attempt}`)
        }
      },
      async ({ messageId }, _attempt, error) => {
        this.store.markStatus(messageId, 'dead_letter', { lastError: this.toErrorMessage(error) })
        return false
      },
      config.retries.attempts,
      config.retries.backoffMs,
    )
  }

  enqueueOutbound(message: OutboundMessage): MessageRecord {
    if (message.idempotencyKey) {
      const existing = this.store.getByIdempotency(message.idempotencyKey)
      if (existing) {
        return existing
      }
    }

    const messageId = message.messageId ?? randomUUID()
    const created = this.store.createOutbound(messageId, message)
    this.queue.enqueue({ messageId })
    return created
  }

  listMessages(status?: string): MessageRecord[] {
    const records = this.store.list()
    if (!status) {
      return records
    }
    return records.filter((record) => record.status === status)
  }

  getMessage(messageId: string): MessageRecord | undefined {
    return this.store.get(messageId)
  }

  replayDeadLetter(messageId: string): MessageRecord | undefined {
    const record = this.store.get(messageId)
    if (!record || record.status !== 'dead_letter' || record.direction !== 'outbound') {
      return undefined
    }
    const updated = this.store.markStatus(messageId, 'queued', { lastError: undefined })
    this.queue.enqueue({ messageId }, 1)
    return updated
  }

  getDeadLetters(): MessageRecord[] {
    return this.store.listDeadLetters()
  }

  getMetrics(): { queueDepth: number; summary: ReturnType<MessageStore['summary']> } {
    return { queueDepth: this.queue.size(), summary: this.store.summary() }
  }

  async processInbound(channel: MessageChannel, body: unknown, headers: Record<string, string | undefined>): Promise<InboundProcessingResult> {
    if (!this.verifyInbound(channel, body, headers)) {
      return { accepted: false, reason: 'webhook signature/secret validation failed' }
    }

    const normalized = this.normalizeInbound(channel, body)
    if (!normalized) {
      return { accepted: false, reason: 'payload not supported' }
    }

    const messageId = normalized.messageId ?? randomUUID()
    this.store.createInbound(messageId, { ...normalized, messageId })

    const routed = await this.routeInbound({
      ...normalized,
      messageId,
    })

    this.store.markStatus(messageId, routed ? 'routed' : 'received')
    return { accepted: true, messageId }
  }

  updateEmailDeliveryStatus(providerMessageId: string, status: 'delivered' | 'failed', error?: string): MessageRecord | undefined {
    const record = this.store.getByProviderMessageId(providerMessageId)
    if (!record) {
      return undefined
    }
    return this.store.markStatus(record.messageId, status, { lastError: error })
  }

  private toErrorMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message
    }
    return String(error)
  }

  private verifyInbound(channel: MessageChannel, payload: unknown, headers: Record<string, string | undefined>): boolean {
    if (channel === 'telegram') {
      const expected = config.channels.telegram.webhookSecret
      if (!expected) {
        return true
      }
      const incoming = headers['x-telegram-bot-api-secret-token'] ?? ''
      return incoming === expected
    }

    if (channel === 'whatsapp') {
      const secret = config.channels.whatsapp.appSecret
      if (!secret) {
        return true
      }

      const signature = headers['x-hub-signature-256']
      if (!signature?.startsWith('sha256=')) {
        return !config.inbound.strictWebhookSecurity
      }

      const expected = `sha256=${createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex')}`
      const expectedBuffer = Buffer.from(expected)
      const actualBuffer = Buffer.from(signature)
      if (expectedBuffer.length !== actualBuffer.length) {
        return false
      }
      return timingSafeEqual(expectedBuffer, actualBuffer)
    }

    if (channel === 'email') {
      const expected = config.channels.email.webhookSecret
      if (!expected) {
        return true
      }
      const incoming = headers['x-cartos-email-secret'] ?? headers['x-sendgrid-webhook-secret']
      return incoming === expected
    }

    if (channel === 'discord') {
      const expected = config.channels.discord.webhookSecret
      if (!expected) {
        return true
      }
      const incoming = headers['x-cartos-discord-secret']
      return incoming === expected
    }

    return true
  }

  private normalizeInbound(channel: MessageChannel, payload: unknown): InboundMessage | undefined {
    const body = payload as Record<string, unknown>

    if (channel === 'telegram') {
      const message = body.message as Record<string, unknown> | undefined
      const chat = message?.chat as Record<string, unknown> | undefined
      const from = message?.from as Record<string, unknown> | undefined
      const text = typeof message?.text === 'string' ? message.text : ''
      if (!chat || !text) {
        return undefined
      }
      return {
        channel: 'telegram',
        from: String(from?.id ?? 'telegram-user'),
        to: String(chat.id ?? ''),
        body: text,
        providerMessageId: `telegram:${chat.id ?? 'chat'}:${message?.message_id ?? Date.now()}`,
        receivedAt: new Date().toISOString(),
      }
    }

    if (channel === 'discord') {
      const content = typeof body.content === 'string' ? body.content : ''
      const from = typeof body.author === 'string' ? body.author : 'discord-user'
      if (!content) {
        return undefined
      }
      return {
        channel: 'discord',
        from,
        body: content,
        providerMessageId: typeof body.id === 'string' ? body.id : undefined,
        receivedAt: new Date().toISOString(),
      }
    }

    if (channel === 'email') {
      const event = body as Record<string, unknown>
      const inboundText = typeof event.text === 'string' ? event.text : ''
      if (inboundText) {
        return {
          channel: 'email',
          from: typeof event.from === 'string' ? event.from : 'unknown@sender',
          to: typeof event.to === 'string' ? event.to : undefined,
          body: inboundText,
          providerMessageId: typeof event.providerMessageId === 'string' ? event.providerMessageId : undefined,
          receivedAt: new Date().toISOString(),
        }
      }
      return undefined
    }

    if (channel === 'whatsapp') {
      const entries = body.entry as Array<Record<string, unknown>> | undefined
      const changes = entries?.[0]?.changes as Array<Record<string, unknown>> | undefined
      const value = changes?.[0]?.value as Record<string, unknown> | undefined
      const messages = value?.messages as Array<Record<string, unknown>> | undefined
      const waMessage = messages?.[0]

      const textBody = (waMessage?.text as Record<string, unknown> | undefined)?.body
      const bodyText = typeof textBody === 'string' ? textBody : ''
      if (!waMessage || !bodyText) {
        return undefined
      }

      return {
        channel: 'whatsapp',
        from: String(waMessage.from ?? ''),
        body: bodyText,
        providerMessageId: typeof waMessage.id === 'string' ? waMessage.id : undefined,
        receivedAt: new Date().toISOString(),
      }
    }

    return undefined
  }

  private async routeInbound(message: InboundMessage): Promise<boolean> {
    if (!config.inbound.workflowUrl) {
      return false
    }

    const response = await fetch(config.inbound.workflowUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.inbound.workflowToken ? { Authorization: `Bearer ${config.inbound.workflowToken}` } : {}),
      },
      body: JSON.stringify({
        source: 'messaging-gateway',
        inbound: message,
      }),
    }).catch(() => undefined)

    return Boolean(response?.ok)
  }
}

export const sendResultToHttp = (result: SendResult): number => (result.ok ? 202 : 500)
