import { randomUUID } from 'node:crypto'
import { parseCartEvent, type CartEvent } from '@cartos/event-schema'
import { z } from 'zod'
import { ContextBuilder } from './contextBuilder'
import {
  campaignFeedbackSchema,
  campaignIntentSchema,
  campaignRecordSchema,
  channelMessageSchema,
  marketingStrategySchema,
  supportedChannels,
  type CampaignFeedback,
  type CampaignIntent,
  type CampaignRecord,
  type CampaignVersion,
  type SupportedChannel,
  type Tone,
} from './domain'
import { ModelRouter } from './llm'
import { CampaignStore } from './campaignStore'
import { inferTone, renderPrompt } from './prompts'

const strategyRepairSchema = z.object({
  strategy: marketingStrategySchema,
})

export class CampaignService {
  constructor(
    private readonly modelRouter: ModelRouter,
    private readonly contextBuilder: ContextBuilder,
    private readonly store: CampaignStore,
  ) {}

  listCampaigns(filter: { query?: string; status?: CampaignRecord['status']; segment?: string }): CampaignRecord[] {
    return this.store.list(filter)
  }

  getCampaign(campaignId: string): CampaignRecord | undefined {
    return this.store.get(campaignId)
  }

  async generateFromEvent(input: {
    event: unknown
    intent?: CampaignIntent
    channels?: SupportedChannel[]
    segment?: string
  }): Promise<CampaignRecord> {
    const event = parseCartEvent(input.event)
    const intent = campaignIntentSchema.parse(input.intent ?? inferIntentFromEvent(event))
    const history = this.store.recentSummaries(5)
    const context = await this.contextBuilder.build(event, input.segment, history)
    const tone = inferTone(context.segment)

    const strategy = await this.generateStrategy({ context, intent, tone, traceId: traceIdFromEvent(event) })
    const channels = input.channels && input.channels.length > 0 ? input.channels : strategy.channels.map((c) => c.channel)
    const messages = await this.generateMessages({
      context,
      channels,
      intent,
      tone,
      traceId: traceIdFromEvent(event),
    })

    const now = new Date().toISOString()
    const version: CampaignVersion = {
      version: 1,
      createdAt: now,
      strategy,
      messages,
      source: 'initial',
    }
    const record = campaignRecordSchema.parse({
      campaignId: `cmp_${randomUUID().slice(0, 8)}`,
      eventType: event.type,
      status: strategy.strategyId.startsWith('fallback_') ? 'fallback' : 'generated',
      createdAt: now,
      updatedAt: now,
      context,
      activeVersion: version,
      versions: [version],
      tags: [event.type, context.segment ?? 'general'],
    })
    return this.store.save(record)
  }

  async refineCampaign(campaignId: string, feedbackInput: unknown): Promise<CampaignRecord> {
    const existing = this.store.get(campaignId)
    if (!existing) {
      throw new Error('campaign not found')
    }

    const feedback = campaignFeedbackSchema.parse(feedbackInput)
    const intent = existing.activeVersion.strategy.intent
    const tone = existing.activeVersion.strategy.tone
    const traceId = `refine_${campaignId}_${existing.versions.length + 1}`
    const priorSummary = existing.activeVersion.strategy.summary
    const feedbackNotes = [
      feedback.notes,
      typeof feedback.engagementRate === 'number' ? `engagementRate=${feedback.engagementRate}` : '',
      typeof feedback.deliveryRate === 'number' ? `deliveryRate=${feedback.deliveryRate}` : '',
    ]
      .filter((n) => n && n.length > 0)
      .join('; ')

    const prompt = renderPrompt('refinement', {
      context: existing.context,
      intent,
      tone,
      priorVersionSummary: priorSummary,
      feedbackNotes,
    })

    let strategy: z.infer<typeof marketingStrategySchema>
    try {
      strategy = await this.completeStructured({
        prompt,
        schema: strategyRepairSchema,
        traceId,
      }).then((resp) => resp.strategy)
    } catch {
      strategy = fallbackStrategy(existing.context.productSummary, intent, tone)
    }

    const messages = await this.generateMessages({
      context: existing.context,
      channels: existing.activeVersion.messages.map((m) => m.channel),
      intent,
      tone: strategy.tone,
      traceId,
    })

    const nextVersion: CampaignVersion = {
      version: existing.versions.length + 1,
      createdAt: new Date().toISOString(),
      strategy,
      messages,
      feedback: feedback as CampaignFeedback,
      source: strategy.strategyId.startsWith('fallback_') ? 'fallback' : 'refinement',
    }
    const status: CampaignRecord['status'] = strategy.strategyId.startsWith('fallback_')
      ? 'fallback'
      : 'generated'
    return this.store.appendVersion(campaignId, nextVersion, status)
  }

  private async generateStrategy(input: {
    context: CampaignRecord['context']
    intent: CampaignIntent
    tone: Tone
    traceId: string
  }): Promise<z.infer<typeof marketingStrategySchema>> {
    const prompt = renderPrompt('strategy', input)
    try {
      return await this.completeStructured({
        prompt,
        schema: marketingStrategySchema,
        traceId: input.traceId,
      })
    } catch {
      return fallbackStrategy(input.context.productSummary, input.intent, input.tone)
    }
  }

  private async generateMessages(input: {
    context: CampaignRecord['context']
    channels: SupportedChannel[]
    intent: CampaignIntent
    tone: Tone
    traceId: string
  }): Promise<Array<z.infer<typeof channelMessageSchema>>> {
    const messages: Array<z.infer<typeof channelMessageSchema>> = []
    for (const channel of input.channels) {
      const prompt = renderPrompt('message', {
        context: input.context,
        intent: input.intent,
        tone: input.tone,
        channel,
      })
      try {
        const message = await this.completeStructured({
          prompt,
          schema: channelMessageSchema,
          traceId: `${input.traceId}_${channel}`,
        })
        messages.push(message)
      } catch {
        messages.push(fallbackMessage(channel, input.context.productSummary, input.intent))
      }
    }
    return messages
  }

  private async completeStructured<T extends z.ZodTypeAny>(args: {
    prompt: string
    schema: T
    traceId: string
  }): Promise<z.infer<T>> {
    const timeoutMs = Number(process.env.AI_TIMEOUT_MS ?? '35000')
    const { text } = await this.modelRouter.complete({
      prompt: args.prompt,
      timeoutMs,
      traceId: args.traceId,
    })

    const parsed = parseJsonObject(text)
    const first = args.schema.safeParse(parsed)
    if (first.success) return first.data

    const repairPrompt = [
      'Repair this JSON to match schema exactly and return JSON only:',
      JSON.stringify(parsed),
    ].join('\n')
    const repaired = await this.modelRouter.complete({
      prompt: repairPrompt,
      timeoutMs,
      traceId: `${args.traceId}_repair`,
    })
    const repairedParsed = parseJsonObject(repaired.text)
    return args.schema.parse(repairedParsed)
  }
}

export function parseEventFromUnknown(event: unknown): CartEvent {
  return parseCartEvent(event)
}

function inferIntentFromEvent(event: CartEvent): CampaignIntent {
  if (event.type === 'variant.created') return 'variant_update'
  return 'launch'
}

function traceIdFromEvent(event: CartEvent): string {
  return event.eventId ?? `evt_${event.type}_${event.data.id}`
}

function parseJsonObject(text: string): unknown {
  const trimmed = text.trim()
  try {
    return JSON.parse(trimmed)
  } catch {
    const firstBrace = trimmed.indexOf('{')
    const lastBrace = trimmed.lastIndexOf('}')
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1))
    }
    throw new Error('model response is not valid JSON')
  }
}

function fallbackStrategy(productSummary: string, intent: CampaignIntent, tone: Tone): z.infer<typeof marketingStrategySchema> {
  return {
    strategyId: `fallback_${randomUUID().slice(0, 6)}`,
    intent,
    tone,
    summary: `Fallback campaign for ${productSummary}`,
    channels: supportedChannels.slice(0, 2).map((channel) => ({
      channel,
      objective: `Promote ${productSummary}`,
      cadence: 'Day 1 + Day 3 reminder',
    })),
    audience: ['all_customers'],
    kpis: ['open_rate', 'click_through_rate'],
    timing: { launchWindow: 'within 24h', timezone: 'UTC' },
  }
}

function fallbackMessage(
  channel: SupportedChannel,
  productSummary: string,
  intent: CampaignIntent,
): z.infer<typeof channelMessageSchema> {
  const body = `Discover ${productSummary}. Campaign intent: ${intent}. Act now for the best results.`
  return {
    channel,
    headline: `${productSummary} is live`,
    body,
    cta: 'Explore now',
    og: { title: `${productSummary} update`, description: body.slice(0, 150) },
    hashtags: ['#cartos', '#commerce'],
  }
}

