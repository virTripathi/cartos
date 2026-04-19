import { optionalEnv } from '@cartos/utils'
import { toneFromSegmentName } from '@cartos/ai-prompts'
import type { CampaignContext, CampaignIntent, SupportedChannel, Tone } from './domain'

type PromptTemplateName = 'strategy' | 'message' | 'refinement'

type TemplateInput = {
  context: CampaignContext
  intent: CampaignIntent
  tone: Tone
  channel?: SupportedChannel
  priorVersionSummary?: string
  feedbackNotes?: string
}

type PromptTemplate = {
  version: string
  render(input: TemplateInput): string
}

const defaultTemplates: Record<PromptTemplateName, PromptTemplate> = {
  strategy: {
    version: 'v1',
    render(input) {
      return [
        'You are CartOS growth strategy AI.',
        `PromptVersion: ${promptVersion('strategy')}`,
        `Intent: ${input.intent}`,
        `Tone: ${input.tone}`,
        `Locale: ${input.context.locale}`,
        `Segment: ${input.context.segment ?? 'general'}`,
        `ProductSummary: ${input.context.productSummary}`,
        `RecentCampaignHistory: ${input.context.campaignHistory.join(' | ') || 'none'}`,
        `SegmentHints: ${input.context.segmentHints.join(', ') || 'none'}`,
        'Return JSON only:',
        '{"strategyId":"string","intent":"launch|discount|feature_highlight|variant_update","tone":"professional|friendly|bold","summary":"string","channels":[{"channel":"email|whatsapp|telegram|discord","objective":"string","cadence":"string"}],"audience":["string"],"kpis":["string"],"timing":{"launchWindow":"string","timezone":"string"}}',
      ].join('\n')
    },
  },
  message: {
    version: 'v1',
    render(input) {
      return [
        'You generate one campaign message.',
        `PromptVersion: ${promptVersion('message')}`,
        `Channel: ${input.channel ?? 'email'}`,
        `Intent: ${input.intent}`,
        `Tone: ${input.tone}`,
        `Locale: ${input.context.locale}`,
        `ProductSummary: ${input.context.productSummary}`,
        `Segment: ${input.context.segment ?? 'general'}`,
        'Return JSON only:',
        '{"channel":"email|whatsapp|telegram|discord","headline":"string","body":"string","cta":"string","og":{"title":"string","description":"string"},"hashtags":["string"]}',
      ].join('\n')
    },
  },
  refinement: {
    version: 'v1',
    render(input) {
      return [
        'You are refining a campaign based on real feedback.',
        `PromptVersion: ${promptVersion('refinement')}`,
        `Intent: ${input.intent}`,
        `Tone: ${input.tone}`,
        `Locale: ${input.context.locale}`,
        `ProductSummary: ${input.context.productSummary}`,
        `PriorVersionSummary: ${input.priorVersionSummary ?? 'n/a'}`,
        `FeedbackNotes: ${input.feedbackNotes ?? 'n/a'}`,
        'Improve clarity and CTA strength while preserving brand safety.',
        'Return JSON only with same strategy schema as before.',
      ].join('\n')
    },
  },
}

function promptVersion(template: PromptTemplateName): string {
  const suffix = template.toUpperCase()
  return optionalEnv(`PROMPT_VERSION_${suffix}`, defaultTemplates[template].version)
}

function promptFromEnv(template: PromptTemplateName): string | undefined {
  const suffix = template.toUpperCase()
  const env = optionalEnv(`PROMPT_TEMPLATE_${suffix}`, '').trim()
  return env.length > 0 ? env : undefined
}

export function inferTone(segment: string | undefined): Tone {
  return toneFromSegmentName(segment)
}

export function renderPrompt(template: PromptTemplateName, input: TemplateInput): string {
  const fromEnv = promptFromEnv(template)
  if (!fromEnv) return defaultTemplates[template].render(input)

  return fromEnv
    .replaceAll('{{intent}}', input.intent)
    .replaceAll('{{tone}}', input.tone)
    .replaceAll('{{locale}}', input.context.locale)
    .replaceAll('{{segment}}', input.context.segment ?? 'general')
    .replaceAll('{{productSummary}}', input.context.productSummary)
    .replaceAll('{{channel}}', input.channel ?? 'email')
    .replaceAll('{{campaignHistory}}', input.context.campaignHistory.join(' | '))
    .replaceAll('{{segmentHints}}', input.context.segmentHints.join(', '))
    .replaceAll('{{priorVersionSummary}}', input.priorVersionSummary ?? '')
    .replaceAll('{{feedbackNotes}}', input.feedbackNotes ?? '')
}

