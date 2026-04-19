import { Controller, Get } from '@nestjs/common'

@Controller('__cartos')
export class CartosHealthController {
  @Get('health')
  health() {
    return { ok: true, service: '@cartos/event-engine' }
  }
}
