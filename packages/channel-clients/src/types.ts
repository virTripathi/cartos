import type { OutboundMessage } from '@cartos/shared-types'

export type SendResult = { ok: true; providerMessageId?: string } | { ok: false; error: string }

export interface ChannelSender {
  send(message: OutboundMessage): Promise<SendResult>
}
