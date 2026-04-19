import type { OutboundMessage } from '@cartos/shared-types'
import nodemailer from 'nodemailer'
import { cartosLog } from '../structured-log'

async function sendEmail(message: OutboundMessage): Promise<void> {
  const smtpUrl = process.env.SMTP_URL?.trim()
  if (!smtpUrl) {
    cartosLog('warn', 'email_skip_no_smtp_url')
    return
  }
  const transport = nodemailer.createTransport(smtpUrl)
  await transport.sendMail({
    from: process.env.SMTP_FROM ?? 'cartos@localhost',
    to: message.to,
    subject: message.subject ?? 'CartOS campaign',
    text: message.body,
    html: `<p>${escapeHtml(message.body)}</p>`,
  })
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

async function sendTelegram(message: OutboundMessage): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim()
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim() ?? message.to
  if (!token || !chatId) {
    cartosLog('warn', 'telegram_skip_missing_token_or_chat')
    return
  }
  const url = `https://api.telegram.org/bot${token}/sendMessage`
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: message.body.slice(0, 4000) }),
  })
  if (!resp.ok) {
    const t = await resp.text().catch(() => '')
    throw new Error(`Telegram send failed (${resp.status}): ${t}`)
  }
}

async function sendDiscord(message: OutboundMessage): Promise<void> {
  const webhook = process.env.DISCORD_WEBHOOK_URL?.trim() ?? message.to
  if (!webhook || !webhook.startsWith('https://discord')) {
    cartosLog('warn', 'discord_skip_invalid_webhook')
    return
  }
  const resp = await fetch(webhook, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      embeds: [
        {
          title: message.subject ?? 'CartOS',
          description: message.body.slice(0, 4000),
        },
      ],
    }),
  })
  if (!resp.ok) {
    const t = await resp.text().catch(() => '')
    throw new Error(`Discord webhook failed (${resp.status}): ${t}`)
  }
}

async function sendWhatsAppTwilio(message: OutboundMessage): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim()
  const token = process.env.TWILIO_AUTH_TOKEN?.trim()
  const from = process.env.TWILIO_WHATSAPP_FROM?.trim()
  const to = process.env.TWILIO_WHATSAPP_TO?.trim() ?? message.to
  if (!sid || !token || !from || !to) {
    cartosLog('warn', 'whatsapp_skip_missing_twilio_env')
    return
  }
  const auth = Buffer.from(`${sid}:${token}`).toString('base64')
  const body = new URLSearchParams({
    From: from,
    To: to,
    Body: message.body.slice(0, 1500),
  })
  const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      authorization: `Basic ${auth}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body,
  })
  if (!resp.ok) {
    const t = await resp.text().catch(() => '')
    throw new Error(`Twilio WhatsApp failed (${resp.status}): ${t}`)
  }
}

export async function deliverOutbound(message: OutboundMessage): Promise<void> {
  switch (message.channel) {
    case 'email':
      await sendEmail(message)
      return
    case 'telegram':
      await sendTelegram(message)
      return
    case 'discord':
      await sendDiscord(message)
      return
    case 'whatsapp':
      await sendWhatsAppTwilio(message)
      return
    default:
      cartosLog('warn', 'unknown_outbound_channel', { channel: (message as OutboundMessage).channel })
  }
}
