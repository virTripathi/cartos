export type MessageChannel = 'whatsapp' | 'telegram' | 'email' | 'discord'

export type MessageDirection = 'outbound' | 'inbound'

export type MessageLifecycleStatus =
  | 'queued'
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'dead_letter'
  | 'received'
  | 'routed'

export type OutboundMessage = {
  messageId?: string
  idempotencyKey?: string
  channel: MessageChannel
  to: string
  subject?: string
  body: string
  metadata?: Record<string, string>
  requestedAt?: string
}

export type InboundMessage = {
  messageId?: string
  channel: MessageChannel
  from: string
  to?: string
  body: string
  providerMessageId?: string
  metadata?: Record<string, string>
  receivedAt?: string
}

export type MessageRecord = {
  messageId: string
  idempotencyKey?: string
  direction: MessageDirection
  channel: MessageChannel
  to?: string
  from?: string
  subject?: string
  body: string
  metadata: Record<string, string>
  providerMessageId?: string
  status: MessageLifecycleStatus
  attempts: number
  lastError?: string
  createdAt: string
  updatedAt: string
}
