import { z } from 'zod'

export const supportedChannels = ['email', 'whatsapp', 'telegram', 'discord'] as const
export type SupportedChannel = (typeof supportedChannels)[number]

export const campaignIntentSchema = z.enum([
  'launch',
  'discount',
  'feature_highlight',
  'variant_update',
])
export type CampaignIntent = z.infer<typeof campaignIntentSchema>

export const toneSchema = z.enum(['professional', 'friendly', 'bold'])
export type Tone = z.infer<typeof toneSchema>

export const strategyChannelSchema = z.object({
  channel: z.enum(supportedChannels),
  objective: z.string().min(4).max(240),
  cadence: z.string().min(3).max(80),
})

export const marketingStrategySchema = z.object({
  strategyId: z.string().min(1),
  intent: campaignIntentSchema,
  tone: toneSchema,
  summary: z.string().min(12).max(800),
  channels: z.array(strategyChannelSchema).min(1),
  audience: z.array(z.string().min(2).max(80)).min(1),
  kpis: z.array(z.string().min(2).max(80)).min(1),
  timing: z.object({
    launchWindow: z.string().min(4).max(80),
    timezone: z.string().min(2).max(40),
  }),
})
export type MarketingStrategy = z.infer<typeof marketingStrategySchema>

export const channelMessageSchema = z.object({
  channel: z.enum(supportedChannels),
  headline: z.string().min(4).max(120),
  body: z.string().min(6).max(700),
  cta: z.string().min(2).max(90),
  og: z.object({
    title: z.string().min(4).max(90),
    description: z.string().min(8).max(180),
  }),
  hashtags: z.array(z.string().min(2).max(40)).max(6),
})
export type ChannelMessage = z.infer<typeof channelMessageSchema>

export const campaignFeedbackSchema = z.object({
  engagementRate: z.number().min(0).max(1).optional(),
  deliveryRate: z.number().min(0).max(1).optional(),
  notes: z.string().min(3).max(1000).optional(),
})
export type CampaignFeedback = z.infer<typeof campaignFeedbackSchema>

export const campaignContextSchema = z.object({
  productSummary: z.string().min(1),
  productId: z.string().optional(),
  segment: z.string().optional(),
  locale: z.string().default('en-US'),
  campaignHistory: z.array(z.string()).default([]),
  segmentHints: z.array(z.string()).default([]),
})
export type CampaignContext = z.infer<typeof campaignContextSchema>

export const campaignVersionSchema = z.object({
  version: z.number().int().positive(),
  createdAt: z.string().datetime(),
  strategy: marketingStrategySchema,
  messages: z.array(channelMessageSchema).min(1),
  feedback: campaignFeedbackSchema.optional(),
  source: z.enum(['initial', 'refinement', 'fallback']),
})
export type CampaignVersion = z.infer<typeof campaignVersionSchema>

export const campaignRecordSchema = z.object({
  campaignId: z.string().min(1),
  eventType: z.string().min(1),
  status: z.enum(['generated', 'fallback', 'failed']),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  context: campaignContextSchema,
  activeVersion: campaignVersionSchema,
  versions: z.array(campaignVersionSchema).min(1),
  tags: z.array(z.string()).default([]),
})
export type CampaignRecord = z.infer<typeof campaignRecordSchema>

export const generateCampaignRequestSchema = z.object({
  event: z.unknown(),
  intent: campaignIntentSchema.optional(),
  channels: z.array(z.enum(supportedChannels)).min(1).optional(),
  segment: z.string().min(2).max(80).optional(),
})
export type GenerateCampaignRequest = z.infer<typeof generateCampaignRequestSchema>

