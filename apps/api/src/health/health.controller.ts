// -- Imports bibliothèques --
import { Controller, Get, ServiceUnavailableException } from '@nestjs/common'

// -- Imports internes --
import { HealthService } from './health.service.js'
import type { HealthReport } from './health.service.js'
import { Internal } from '../security/route-markers.js'

@Controller()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Internal()
  @Get('healthz')
  async check(): Promise<HealthReport> {
    const report = await this.health.check()
    if (report.status !== 'ok') {
      throw new ServiceUnavailableException(report)
    }

    return report
  }
}
