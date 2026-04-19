import type { OutboundMessage } from '@cartos/shared-types'
import type { SendResult } from '@cartos/channel-clients'
import type { MessageSender } from './messageSender'
import { config } from '../config'

export class EmailService implements MessageSender {
  async send(message: OutboundMessage): Promise<SendResult> {
    if (!config.channels.enabled.has('email')) {
      return { ok: false, error: 'email channel disabled' }
    }

    const provider = config.channels.email.provider
    if (provider === 'sendgrid') {
      return this.sendWithSendGrid(message)
    }
    if (provider === 'smtp' || provider === 'ses') {
      return this.sendWithHttpRelay(message)
    }
    return { ok: true, providerMessageId: `email:stub:${message.to}` }
  }

  private async sendWithSendGrid(message: OutboundMessage): Promise<SendResult> {
    const { sendgridApiKey, from } = config.channels.email
    if (!sendgridApiKey) {
      return { ok: false, error: 'SENDGRID_API_KEY missing' }
    }

    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sendgridApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: message.to }] }],
        from: { email: from },
        subject: message.subject ?? '(no subject)',
        content: [{ type: 'text/plain', value: message.body }],
      }),
    })

    if (!response.ok) {
      return { ok: false, error: `sendgrid send failed (${response.status})` }
    }

    return {
      ok: true,
      providerMessageId: response.headers.get('x-message-id') ?? `email:sendgrid:${Date.now()}`,
    }
  }

  private async sendWithHttpRelay(message: OutboundMessage): Promise<SendResult> {
    const endpoint =
      config.channels.email.provider === 'smtp' ? config.channels.email.smtpEndpoint : config.channels.email.sesEndpoint

    if (!endpoint) {
      return { ok: true, providerMessageId: `email:relay-stub:${message.to}` }
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: config.channels.email.provider,
        to: message.to,
        from: config.channels.email.from,
        subject: message.subject ?? '(no subject)',
        body: message.body,
        metadata: message.metadata ?? {},
      }),
    })

    if (!response.ok) {
      return { ok: false, error: `email relay failed (${response.status})` }
    }
    const data = (await response.json().catch(() => ({}))) as { providerMessageId?: string }
    return {
      ok: true,
      providerMessageId: data.providerMessageId ?? `email:relay:${Date.now()}`,
    }
  }
}
