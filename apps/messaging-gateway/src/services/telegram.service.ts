import type { OutboundMessage } from '@cartos/shared-types'
import type { SendResult } from '@cartos/channel-clients'
import type { MessageSender } from './messageSender'
import { config } from '../config'

export class TelegramService implements MessageSender {
  async send(message: OutboundMessage): Promise<SendResult> {
    if (!config.channels.enabled.has('telegram')) {
      return { ok: false, error: 'telegram channel disabled' }
    }

    const { botToken } = config.channels.telegram
    if (!botToken) {
      return { ok: true, providerMessageId: `telegram:stub:${message.to}` }
    }

    const endpoint = `https://api.telegram.org/bot${botToken}/sendMessage`
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: message.to,
        text: message.body,
      }),
    })

    if (!response.ok) {
      return { ok: false, error: `telegram send failed (${response.status})` }
    }

    const body = (await response.json()) as {
      ok?: boolean
      result?: { message_id?: number; chat?: { id?: number | string } }
    }

    if (!body.ok) {
      return { ok: false, error: 'telegram api returned non-ok result' }
    }

    const providerMessageId = body.result?.message_id
      ? `telegram:${body.result.chat?.id ?? 'chat'}:${body.result.message_id}`
      : `telegram:${message.to}:${Date.now()}`
    return { ok: true, providerMessageId }
  }
}
