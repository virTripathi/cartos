import type { OutboundMessage } from '@cartos/shared-types'
import type { SendResult } from '@cartos/channel-clients'

export type MessageSender = {
  send(message: OutboundMessage): Promise<SendResult>
}
