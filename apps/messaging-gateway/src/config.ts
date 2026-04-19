import type { MessageChannel } from '@cartos/shared-types'

type EmailProvider = 'stub' | 'smtp' | 'ses' | 'sendgrid'

const parseList = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)

const parseBool = (value: string | undefined, fallback = false): boolean => {
  if (!value) {
    return fallback
  }
  const normalized = value.trim().toLowerCase()
  return normalized === '1' || normalized === 'true' || normalized === 'yes'
}

const parseNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const allChannels: MessageChannel[] = ['whatsapp', 'telegram', 'email', 'discord']

const enabledChannels = new Set<MessageChannel>(
  parseList(process.env.MESSAGING_ENABLED_CHANNELS).filter((value): value is MessageChannel =>
    allChannels.includes(value as MessageChannel),
  ),
)

if (enabledChannels.size === 0) {
  allChannels.forEach((channel) => enabledChannels.add(channel))
}

const emailProviderValue = (process.env.EMAIL_PROVIDER ?? 'stub').toLowerCase()
const emailProvider: EmailProvider = ['smtp', 'ses', 'sendgrid'].includes(emailProviderValue)
  ? (emailProviderValue as EmailProvider)
  : 'stub'

export const config = {
  app: {
    port: parseNumber(process.env.PORT, 3003),
    dashboardToken: process.env.DASHBOARD_AUTH_TOKEN ?? '',
  },
  retries: {
    attempts: Math.max(1, parseNumber(process.env.MESSAGING_QUEUE_ATTEMPTS, 5)),
    backoffMs: Math.max(100, parseNumber(process.env.MESSAGING_QUEUE_BACKOFF_MS, 2000)),
  },
  channels: {
    enabled: enabledChannels,
    whatsapp: {
      apiUrl: process.env.WHATSAPP_API_URL ?? 'https://graph.facebook.com/v20.0',
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? '',
      accessToken: process.env.WHATSAPP_ACCESS_TOKEN ?? '',
      appSecret: process.env.WHATSAPP_APP_SECRET ?? '',
      verifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? '',
    },
    telegram: {
      botToken: process.env.TELEGRAM_BOT_TOKEN ?? '',
      webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET ?? '',
    },
    email: {
      provider: emailProvider,
      smtpEndpoint: process.env.EMAIL_SMTP_ENDPOINT ?? '',
      sesEndpoint: process.env.EMAIL_SES_ENDPOINT ?? '',
      sendgridApiKey: process.env.SENDGRID_API_KEY ?? '',
      from: process.env.EMAIL_FROM ?? 'no-reply@cartos.local',
      webhookSecret: process.env.EMAIL_WEBHOOK_SECRET ?? '',
    },
    discord: {
      webhookUrl: process.env.DISCORD_WEBHOOK_URL ?? '',
      webhookSecret: process.env.DISCORD_WEBHOOK_SECRET ?? '',
    },
  },
  inbound: {
    workflowUrl: process.env.WORKFLOW_INGEST_URL ?? '',
    workflowToken: process.env.WORKFLOW_INGEST_TOKEN ?? '',
    strictWebhookSecurity: parseBool(process.env.STRICT_WEBHOOK_SECURITY, false),
  },
} as const
