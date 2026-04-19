import { Module } from '@nestjs/common'
import { RoutingService } from './routing.service'
import { ConsumerRegistryService } from './consumer-registry.service'
import { WorkflowHistoryService } from './history.service'
import { OrchestrationService } from './orchestration.service'
import { OrchestrationHistoryController } from './orchestration-history.controller'

@Module({
  controllers: [OrchestrationHistoryController],
  providers: [RoutingService, ConsumerRegistryService, WorkflowHistoryService, OrchestrationService],
  exports: [OrchestrationService],
})
export class OrchestrationModule {}
