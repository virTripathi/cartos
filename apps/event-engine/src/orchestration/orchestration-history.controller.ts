import { Controller, Get, Param } from '@nestjs/common'
import { OrchestrationService } from './orchestration.service'

@Controller('__cartos/workflows')
export class OrchestrationHistoryController {
  constructor(private readonly orchestration: OrchestrationService) {}

  @Get(':executionId')
  async getHistory(@Param('executionId') executionId: string) {
    const history = await this.orchestration.historyFor(executionId)
    return { executionId, items: history }
  }
}
