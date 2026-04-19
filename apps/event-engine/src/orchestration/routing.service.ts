import { Injectable } from '@nestjs/common'
import type { CartEvent } from '@cartos/event-schema'

type RoutingRule = {
  eventType: CartEvent['type']
  consumers: string[]
}

@Injectable()
export class RoutingService {
  private readonly rules: RoutingRule[]

  constructor() {
    this.rules = this.loadRulesFromEnv()
  }

  resolveConsumers(event: CartEvent): string[] {
    const matched = this.rules.find((rule) => rule.eventType === event.type)
    return matched?.consumers?.length ? matched.consumers : ['ai-engine']
  }

  private loadRulesFromEnv(): RoutingRule[] {
    const raw = process.env.EVENT_ROUTING_RULES_JSON
    if (!raw) {
      return [
        { eventType: 'product.created', consumers: ['ai-engine'] },
        { eventType: 'variant.created', consumers: ['ai-engine'] },
      ]
    }

    try {
      const parsed = JSON.parse(raw) as RoutingRule[]
      const valid = parsed.filter(
        (rule) =>
          (rule.eventType === 'product.created' || rule.eventType === 'variant.created') &&
          Array.isArray(rule.consumers) &&
          rule.consumers.every((consumer) => typeof consumer === 'string' && consumer.length > 0)
      )
      return valid.length ? valid : []
    } catch {
      return []
    }
  }
}
