import type { OutboundMessage } from '@cartos/shared-types'
import type { SendResult } from '@cartos/channel-clients'
import type { MessageSender } from './messageSender'
import { config } from '../config'

export class WhatsAppService implements MessageSender {
  async send(message: OutboundMessage): Promise<SendResult> {
    if (!config.channels.enabled.has('whatsapp')) {
      return { ok: false, error: 'whatsapp channel disabled' }
    }

    const { accessToken, phoneNumberId, apiUrl } = config.channels.whatsapp
    if (!accessToken || !phoneNumberId) {
      return { ok: true, providerMessageId: `whatsapp:stub:${message.to}` }
    }

    const payload = {
      messaging_product: 'whatsapp',
      to: message.to,
      type: 'text',
      text: {
        body: message.body,
      },
    }

    const response = await fetch(`${apiUrl}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      return { ok: false, error: `whatsapp send failed (${response.status})` }
    }

    const body = (await response.json()) as { messages?: Array<{ id?: string }> }
    const providerMessageId = body.messages?.[0]?.id ?? `whatsapp:${message.to}:${Date.now()}`
    return { ok: true, providerMessageId }
  }
}
