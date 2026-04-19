import type { OutboundMessage } from '@cartos/shared-types'
import type { SendResult } from '@cartos/channel-clients'
import type { MessageSender } from './messageSender'
import { config } from '../config'

export class DiscordService implements MessageSender {
  async send(message: OutboundMessage): Promise<SendResult> {
    if (!config.channels.enabled.has('discord')) {
      return { ok: false, error: 'discord channel disabled' }
    }

    const { webhookUrl } = config.channels.discord
    if (!webhookUrl) {
      return { ok: true, providerMessageId: `discord:stub:${message.to}` }
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: message.body,
      }),
    })

    if (!response.ok) {
      return { ok: false, error: `discord send failed (${response.status})` }
    }
    return { ok: true, providerMessageId: `discord:${Date.now()}` }
  }
}
