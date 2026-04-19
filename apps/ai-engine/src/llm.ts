import axios from 'axios'
import { optionalEnv } from '@cartos/utils'

export type CompletionRequest = {
  prompt: string
  timeoutMs: number
  traceId: string
}

export type ModelProvider = {
  name: string
  complete(input: CompletionRequest): Promise<string>
}

type CircuitState = {
  failures: number
  openedUntil: number
}

class CircuitBreaker {
  private readonly maxFailures: number
  private readonly cooldownMs: number
  private readonly states = new Map<string, CircuitState>()

  constructor(maxFailures: number, cooldownMs: number) {
    this.maxFailures = maxFailures
    this.cooldownMs = cooldownMs
  }

  canUse(providerName: string): boolean {
    const state = this.states.get(providerName)
    if (!state) return true
    return state.openedUntil <= Date.now()
  }

  onSuccess(providerName: string): void {
    this.states.set(providerName, { failures: 0, openedUntil: 0 })
  }

  onFailure(providerName: string): void {
    const prev = this.states.get(providerName) ?? { failures: 0, openedUntil: 0 }
    const nextFailures = prev.failures + 1
    if (nextFailures >= this.maxFailures) {
      this.states.set(providerName, { failures: nextFailures, openedUntil: Date.now() + this.cooldownMs })
      return
    }
    this.states.set(providerName, { failures: nextFailures, openedUntil: 0 })
  }
}

class OllamaProvider implements ModelProvider {
  readonly name = 'ollama'

  async complete(input: CompletionRequest): Promise<string> {
    const baseUrl = optionalEnv('OLLAMA_BASE_URL', 'http://127.0.0.1:11434').replace(/\/$/, '')
    const model = optionalEnv('OLLAMA_MODEL', 'llama3.2')
    const resp = await axios.post(
      `${baseUrl}/api/generate`,
      { model, prompt: input.prompt, stream: false },
      {
        timeout: input.timeoutMs,
        headers: { 'x-trace-id': input.traceId },
      },
    )

    const text = (resp.data as { response?: string } | undefined)?.response?.trim()
    if (!text) {
      throw new Error('Ollama returned empty response')
    }
    return text
  }
}

class HuggingFaceProvider implements ModelProvider {
  readonly name = 'huggingface'

  async complete(input: CompletionRequest): Promise<string> {
    const token = optionalEnv('HF_API_TOKEN', '')
    const model = optionalEnv('HF_MODEL', 'HuggingFaceH4/zephyr-7b-beta')
    if (!token) {
      return [
        '[hf-placeholder] Missing HF_API_TOKEN. Returning deterministic fallback text.',
        `model=${model}`,
        input.prompt.slice(0, 400),
      ].join('\n')
    }

    const url = `https://api-inference.huggingface.co/models/${encodeURIComponent(model)}`
    const resp = await axios.post(
      url,
      { inputs: input.prompt, parameters: { max_new_tokens: 350, return_full_text: false } },
      {
        timeout: input.timeoutMs,
        headers: { Authorization: `Bearer ${token}`, 'x-trace-id': input.traceId },
      },
    )

    const data = resp.data as
      | Array<{ generated_text?: string }>
      | { generated_text?: string; error?: string }
      | undefined

    if (Array.isArray(data)) {
      const text = data[0]?.generated_text?.trim()
      if (text) return text
    } else if (data?.generated_text?.trim()) {
      return data.generated_text.trim()
    }

    if (!Array.isArray(data) && data?.error) {
      throw new Error(`HF error: ${data.error}`)
    }

    throw new Error('HuggingFace returned empty response')
  }
}

export class ModelRouter {
  private readonly providers: ModelProvider[]
  private readonly breaker: CircuitBreaker

  constructor() {
    const pref = optionalEnv('AI_PROVIDER', 'auto').toLowerCase()
    const ollama = new OllamaProvider()
    const hf = new HuggingFaceProvider()

    if (pref === 'ollama') {
      this.providers = [ollama, hf]
    } else if (pref === 'huggingface') {
      this.providers = [hf, ollama]
    } else {
      this.providers = [ollama, hf]
    }

    this.breaker = new CircuitBreaker(
      Number(optionalEnv('AI_CIRCUIT_MAX_FAILURES', '3')),
      Number(optionalEnv('AI_CIRCUIT_COOLDOWN_MS', '30000')),
    )
  }

  async complete(input: CompletionRequest): Promise<{ text: string; provider: string }> {
    let lastError: unknown = undefined
    for (const provider of this.providers) {
      if (!this.breaker.canUse(provider.name)) continue
      try {
        const text = await provider.complete(input)
        this.breaker.onSuccess(provider.name)
        return { text, provider: provider.name }
      } catch (error) {
        this.breaker.onFailure(provider.name)
        lastError = error
      }
    }
    throw new Error(`All providers failed: ${String(lastError)}`)
  }
}

