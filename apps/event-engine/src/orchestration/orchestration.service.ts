import { Injectable } from '@nestjs/common'
import type { CartEvent } from '@cartos/event-schema'
import { ConsumerRegistryService } from './consumer-registry.service'
import { RoutingService } from './routing.service'
import { WorkflowHistoryService } from './history.service'
import type { WorkflowDefinition, WorkflowExecutionContext, WorkflowStep } from './types'

@Injectable()
export class OrchestrationService {
  constructor(
    private readonly routing: RoutingService,
    private readonly consumers: ConsumerRegistryService,
    private readonly history: WorkflowHistoryService
  ) {}

  async execute(event: CartEvent, context: Omit<WorkflowExecutionContext, 'executionId'>): Promise<string> {
    const executionId = `${context.jobId ?? context.idempotencyKey ?? event.type}-${Date.now()}`
    const executionContext: WorkflowExecutionContext = { ...context, executionId }
    const workflow = this.resolveWorkflow(event)

    await this.history.append(executionId, {
      at: new Date().toISOString(),
      level: 'info',
      status: 'started',
      detail: `Workflow "${workflow.name}" started for ${event.type}.`,
    })

    for (let index = 0; index < workflow.steps.length; index += 1) {
      const step = workflow.steps[index]
      await this.runStep(step, event, executionContext, index)
    }

    await this.history.append(executionId, {
      at: new Date().toISOString(),
      level: 'info',
      status: 'completed',
      detail: `Workflow "${workflow.name}" completed.`,
    })

    return executionId
  }

  async historyFor(executionId: string) {
    return this.history.get(executionId)
  }

  private async runStep(
    step: WorkflowStep,
    event: CartEvent,
    context: WorkflowExecutionContext,
    stepIndex: number
  ): Promise<void> {
    try {
      if (step.type === 'delay') {
        await this.history.append(context.executionId, {
          at: new Date().toISOString(),
          level: 'info',
          status: 'delay',
          detail: `Delaying workflow for ${step.ms} ms.`,
          step: stepIndex,
        })
        await new Promise((resolve) => setTimeout(resolve, step.ms))
        return
      }

      await this.history.append(context.executionId, {
        at: new Date().toISOString(),
        level: 'info',
        status: 'dispatch',
        detail: `Dispatching event to consumer "${step.consumer}".`,
        step: stepIndex,
      })
      await this.consumers.dispatch(step.consumer, event, context)
      await this.history.append(context.executionId, {
        at: new Date().toISOString(),
        level: 'info',
        status: 'dispatch_succeeded',
        detail: `Consumer "${step.consumer}" processed event.`,
        step: stepIndex,
      })
    } catch (error) {
      await this.history.append(context.executionId, {
        at: new Date().toISOString(),
        level: 'error',
        status: 'step_failed',
        detail: `Step ${stepIndex} failed: ${String(error)}`,
        step: stepIndex,
      })
      throw error
    }
  }

  private resolveWorkflow(event: CartEvent): WorkflowDefinition {
    const configured = this.loadWorkflowsFromEnv().find((workflow) => workflow.eventTypes.includes(event.type))
    if (configured) return configured

    const consumers = this.routing.resolveConsumers(event)
    return {
      name: `default-${event.type}`,
      eventTypes: [event.type],
      steps: consumers.map((consumer) => ({ type: 'dispatch', consumer })),
    }
  }

  private loadWorkflowsFromEnv(): WorkflowDefinition[] {
    const raw = process.env.EVENT_WORKFLOWS_JSON
    if (!raw) return []

    try {
      const parsed = JSON.parse(raw) as WorkflowDefinition[]
      return parsed.filter(
        (workflow) =>
          typeof workflow.name === 'string' &&
          workflow.name.length > 0 &&
          Array.isArray(workflow.eventTypes) &&
          workflow.eventTypes.every((type) => type === 'product.created' || type === 'variant.created') &&
          Array.isArray(workflow.steps) &&
          workflow.steps.every((step) => this.isValidStep(step))
      )
    } catch {
      return []
    }
  }

  private isValidStep(step: WorkflowStep): boolean {
    if (step.type === 'dispatch') {
      return typeof step.consumer === 'string' && step.consumer.length > 0
    }
    return Number.isFinite(step.ms) && step.ms >= 0
  }
}
