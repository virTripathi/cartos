import type { OutboundMessage } from '@cartos/shared-types'
import type { ChannelSender, SendResult } from './types'

/** Dev-safe default: returns a stub id without calling external APIs */
export class StubChannelSender implements ChannelSender {
  async send(message: OutboundMessage): Promise<SendResult> {
    return { ok: true, providerMessageId: `stub:${message.channel}` }
  }
}
