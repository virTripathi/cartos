import type { CartEvent } from '@cartos/event-schema'
import type { WorkflowExecutionContext } from './types'

export interface EventConsumer {
  readonly name: string
  dispatch(event: CartEvent, context: WorkflowExecutionContext): Promise<void>
}
