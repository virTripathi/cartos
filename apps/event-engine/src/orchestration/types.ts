import type { CartEvent } from '@cartos/event-schema'

export type WorkflowStep =
  | { type: 'dispatch'; consumer: string }
  | { type: 'delay'; ms: number }

export type WorkflowDefinition = {
  name: string
  eventTypes: CartEvent['type'][]
  steps: WorkflowStep[]
}

export type WorkflowExecutionContext = {
  executionId: string
  idempotencyKey?: string
  jobId?: string
}

export type WorkflowHistoryEntry = {
  at: string
  level: 'info' | 'error'
  status: string
  detail: string
  step?: number
}
