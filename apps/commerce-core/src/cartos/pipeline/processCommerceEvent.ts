import { parseCartEvent, type CartEvent } from '@cartos/event-schema'
import { toneFromSegmentName } from '@cartos/ai-prompts'
import type { CampaignIntent } from '@cartos/ai-prompts'
import type { OutboundMessage } from '@cartos/shared-types'
import { deliverOutbound } from '../channels/outbound'
import { dedupeKeyForEvent, eventSummary } from '../dedupe'
import { findCampaignByDedupeKey, insertCampaign } from '../db/campaigns'
import { listSegments } from '../db/segments'
import { enabledOutboundChannels } from '../env'
import { bump } from '../metrics'
import { generateMarketingWithOllama } from '../ollama'
import { buildOpenGraphBundle } from '../open-graph'
import { MinuteRateLimiter } from '../rate-limit'
import { cartosLog } from '../structured-log'
import { emitCommerceEvent } from '../../utils/emitCommerceEvent'

const limiter = new MinuteRateLimiter()

function intentFor(event: CartEvent): CampaignIntent {
  return event.type === 'product.created' ? 'launch' : 'variant_update'
}

function buildOutboundMessages(event: CartEvent, text: string): OutboundMessage[] {
  const channels = enabledOutboundChannels()
  const messages: OutboundMessage[] = []
  const productId = event.type === 'product.created' ? event.data.id : event.data.productId

  if (channels.includes('email')) {
    const to = process.env.CARTOS_EMAIL_TO?.trim()
    if (to) {
      messages.push({
        channel: 'email',
        to,
        subject: `CartOS: ${event.type}`,
        body: text,
        metadata: { productId },
      })
    }
  }
  if (channels.includes('telegram')) {
    messages.push({
      channel: 'telegram',
      to: process.env.TELEGRAM_CHAT_ID?.trim() ?? '',
      body: text,
      metadata: { productId },
    })
  }
  if (channels.includes('discord')) {
    const hook = process.env.DISCORD_WEBHOOK_URL?.trim()
    if (hook) {
      messages.push({
        channel: 'discord',
        to: hook,
        subject: 'New commerce activity',
        body: text,
        metadata: { productId },
      })
    }
  }
  if (channels.includes('whatsapp')) {
    messages.push({
      channel: 'whatsapp',
      to: process.env.TWILIO_WHATSAPP_TO?.trim() ?? '',
      body: text,
      metadata: { productId },
    })
  }
  return messages
}

export async function processCommerceEventPayload(raw: unknown): Promise<void> {
  bump('commerceEventsReceived')
  const event = parseCartEvent(raw)
  const dedupeKey = dedupeKeyForEvent(event)

  const existing = await findCampaignByDedupeKey(dedupeKey)
  if (existing) {
    bump('campaignsSkippedDuplicate')
    cartosLog('info', 'campaign_duplicate_skipped', { dedupeKey })
    return
  }

  const summary = eventSummary(event)
  const segments = await listSegments()
  const tone = toneFromSegmentName(segments[0]?.name)
  const marketing = await generateMarketingWithOllama({
    productSummary: summary,
    intent: intentFor(event),
    tone,
  })

  const productId = event.type === 'product.created' ? event.data.id : event.data.productId
  const og = buildOpenGraphBundle({ marketing, productId })

  try {
    await insertCampaign({
      dedupeKey,
      eventType: event.type,
      sourcePayload: event,
      marketingJson: marketing,
      ogJson: og,
    })
  } catch (e: unknown) {
    const code = typeof e === 'object' && e && 'code' in e ? (e as { code?: string }).code : undefined
    if (code === '23505') {
      bump('campaignsSkippedDuplicate')
      cartosLog('info', 'campaign_race_duplicate', { dedupeKey })
      return
    }
    throw e
  }
  bump('campaignsCreated')

  const text = `${marketing.headline}\n\n${marketing.body}\n\n${marketing.cta}\n\n${marketing.bullets.map((b) => `• ${b}`).join('\n')}`

  const messages = buildOutboundMessages(event, text)
  for (const m of messages) {
    bump('deliveriesAttempted')
    await limiter.consume(`outbound:${m.channel}`)
    try {
      await deliverOutbound(m)
      bump('deliveriesSucceeded')
    } catch (e) {
      bump('deliveriesFailed')
      cartosLog('error', 'outbound_delivery_failed', { channel: m.channel, err: String(e) })
      throw e
    }
  }

  bump('commerceEventsProcessed')
  await emitCommerceEvent(event)
}

export async function processCommerceEventSafe(raw: unknown): Promise<void> {
  try {
    await processCommerceEventPayload(raw)
  } catch (e) {
    cartosLog('error', 'process_commerce_event_failed', { err: String(e) })
    throw e
  }
}
