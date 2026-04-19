import type { AgentContext } from '@cartos/shared-types'
import { generateMessagePrompt, marketingStrategyPrompt } from '@cartos/ai-prompts'
import { optionalEnv } from '@cartos/utils'
import axios from 'axios'

export async function marketingStrategy(ctx: AgentContext, productSummary: string): Promise<string> {
  const prompt = marketingStrategyPrompt(productSummary)
  return await completeWithOllama({ prompt, ctx })
}

export async function generateMessage(
  ctx: AgentContext,
  channel: string,
  intent: string,
): Promise<string> {
  const prompt = generateMessagePrompt(channel, intent)
  return await completeWithOllama({ prompt, ctx })
}

type CompleteArgs = { prompt: string; ctx: AgentContext }

async function completeWithOllama(args: CompleteArgs): Promise<string> {
  const baseUrl = optionalEnv('OLLAMA_BASE_URL', 'http://127.0.0.1:11434')
  const model = optionalEnv('OLLAMA_MODEL', 'llama3.2')
  const localeHint = args.ctx.locale ? `\nLocale: ${args.ctx.locale}` : ''
  const prompt = `${args.prompt}${localeHint}`

  try {
    const resp = await axios.post(
      `${baseUrl.replace(/\/$/, '')}/api/generate`,
      {
        model,
        prompt,
        stream: false,
      },
      { timeout: 60_000 },
    )

    const text = (resp.data as { response?: string } | undefined)?.response
    if (text && text.trim().length > 0) return text.trim()
  } catch {
    // Ollama not running — fall back to deterministic placeholder output
  }

  return [
    '[placeholder] Ollama unavailable — returning templated output.',
    '',
    prompt.split('\n').slice(0, 6).join('\n'),
  ].join('\n')
}
