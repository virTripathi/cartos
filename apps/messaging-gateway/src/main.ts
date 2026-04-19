import express from 'express'
import type { OutboundMessage } from '@cartos/shared-types'
import { WhatsAppService } from './services/whatsapp.service'
import { TelegramService } from './services/telegram.service'
import { EmailService } from './services/email.service'
import { DiscordService } from './services/discord.service'
import type { MessageSender } from './services/messageSender'
import { MessageStore } from './store/messageStore'
import { GatewayService } from './services/gateway.service'
import { config } from './config'

const app = express()
app.use(express.json({ limit: '1mb' }))

const senders: Record<OutboundMessage['channel'], MessageSender> = {
  whatsapp: new WhatsAppService(),
  telegram: new TelegramService(),
  email: new EmailService(),
  discord: new DiscordService(),
}

const store = new MessageStore()
const gateway = new GatewayService(senders, store)
const healthPayload = { ok: true as const, service: '@cartos/messaging-gateway' }
app.get('/health', (_req, res) => res.json(healthPayload))
app.get('/__cartos/health', (_req, res) => res.json(healthPayload))

app.post('/messages/send', (req, res, next) => {
  void (async () => {
    const message = req.body as OutboundMessage
    if (!message?.channel || !message?.to || !message?.body) {
      res.status(400).json({
        ok: false,
        error: 'invalid payload: expected channel, to, body',
      })
      return
    }
    const record = gateway.enqueueOutbound(message)
    res.status(202).json({
      ok: true,
      messageId: record.messageId,
      status: record.status,
    })
  })().catch(next)
})

app.get('/messages/:messageId', (req, res) => {
  const record = gateway.getMessage(req.params.messageId)
  if (!record) {
    res.status(404).json({ ok: false, error: 'message not found' })
    return
  }
  res.json({ ok: true, message: record })
})

app.get('/messages', (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : undefined
  res.json({
    ok: true,
    messages: gateway.listMessages(status),
  })
})

app.get('/messages/dlq', (_req, res) => {
  res.json({ ok: true, deadLetters: gateway.getDeadLetters() })
})

app.post('/messages/:messageId/replay', (req, res) => {
  const replayed = gateway.replayDeadLetter(req.params.messageId)
  if (!replayed) {
    res.status(404).json({ ok: false, error: 'dead-letter message not found' })
    return
  }
  res.json({ ok: true, message: replayed })
})

app.get('/channels/config', (req, res) => {
  const token = req.headers['x-cartos-auth-token']
  if (config.app.dashboardToken && token !== config.app.dashboardToken) {
    res.status(401).json({ ok: false, error: 'unauthorized' })
    return
  }

  res.json({
    ok: true,
    channels: {
      enabled: [...config.channels.enabled],
      emailProvider: config.channels.email.provider,
      hasWhatsAppToken: Boolean(config.channels.whatsapp.accessToken),
      hasTelegramToken: Boolean(config.channels.telegram.botToken),
      hasDiscordWebhook: Boolean(config.channels.discord.webhookUrl),
      hasWorkflowRoute: Boolean(config.inbound.workflowUrl),
    },
  })
})

app.get('/__cartos/metrics', (req, res) => {
  const token = req.headers['x-cartos-auth-token']
  if (config.app.dashboardToken && token !== config.app.dashboardToken) {
    res.status(401).json({ ok: false, error: 'unauthorized' })
    return
  }
  res.json({ ok: true, metrics: gateway.getMetrics() })
})

app.get('/webhooks/whatsapp', (req, res) => {
  const verifyToken = config.channels.whatsapp.verifyToken
  const mode = req.query['hub.mode']
  const challenge = req.query['hub.challenge']
  const token = req.query['hub.verify_token']
  if (mode === 'subscribe' && token === verifyToken && typeof challenge === 'string') {
    res.status(200).send(challenge)
    return
  }
  res.status(403).send('forbidden')
})

app.post('/webhooks/whatsapp', (req, res) => {
  void gateway
    .processInbound('whatsapp', req.body, {
      'x-hub-signature-256': req.header('x-hub-signature-256') ?? undefined,
    })
    .then((result) => {
      if (!result.accepted) {
        res.status(401).json({ ok: false, reason: result.reason })
        return
      }
      res.status(202).json({ ok: true, messageId: result.messageId })
    })
    .catch(() => {
      res.status(500).json({ ok: false, error: 'failed to process inbound whatsapp message' })
    })
})

app.post('/webhooks/telegram', (req, res) => {
  void gateway
    .processInbound('telegram', req.body, {
      'x-telegram-bot-api-secret-token': req.header('x-telegram-bot-api-secret-token') ?? undefined,
    })
    .then((result) => {
      if (!result.accepted) {
        res.status(401).json({ ok: false, reason: result.reason })
        return
      }
      res.status(202).json({ ok: true, messageId: result.messageId })
    })
    .catch(() => {
      res.status(500).json({ ok: false, error: 'failed to process inbound telegram update' })
    })
})

app.post('/webhooks/email', (req, res) => {
  const payload = req.body as Record<string, unknown>
  const eventType = typeof payload.event === 'string' ? payload.event : ''
  const providerMessageId = typeof payload.providerMessageId === 'string' ? payload.providerMessageId : ''

  if ((eventType === 'delivered' || eventType === 'failed') && providerMessageId) {
    const updated = gateway.updateEmailDeliveryStatus(
      providerMessageId,
      eventType,
      typeof payload.error === 'string' ? payload.error : undefined,
    )
    if (!updated) {
      res.status(404).json({ ok: false, error: 'provider message id not found' })
      return
    }
    res.status(200).json({ ok: true, message: updated })
    return
  }

  void gateway
    .processInbound('email', req.body, {
      'x-cartos-email-secret': req.header('x-cartos-email-secret') ?? undefined,
      'x-sendgrid-webhook-secret': req.header('x-sendgrid-webhook-secret') ?? undefined,
    })
    .then((result) => {
      if (!result.accepted) {
        res.status(401).json({ ok: false, reason: result.reason })
        return
      }
      res.status(202).json({ ok: true, messageId: result.messageId })
    })
    .catch(() => {
      res.status(500).json({ ok: false, error: 'failed to process inbound email webhook' })
    })
})

app.post('/webhooks/discord', (req, res) => {
  void gateway
    .processInbound('discord', req.body, {
      'x-cartos-discord-secret': req.header('x-cartos-discord-secret') ?? undefined,
    })
    .then((result) => {
      if (!result.accepted) {
        res.status(401).json({ ok: false, reason: result.reason })
        return
      }
      res.status(202).json({ ok: true, messageId: result.messageId })
    })
    .catch(() => {
      res.status(500).json({ ok: false, error: 'failed to process inbound discord webhook' })
    })
})

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = error instanceof Error ? error.message : 'internal error'
  res.status(500).json({ ok: false, error: message })
})

const port = config.app.port
app.listen(port, () => {
  console.log(`messaging-gateway listening on :${port}`)
})
