// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { MonitoringProbes } from './monitoring-probes.service.js'
import { MonitoringController } from './monitoring.controller.js'
import { MonitoringRepo } from './monitoring.repo.js'
import { MonitoringService } from './monitoring.service.js'

@Module({
  controllers: [MonitoringController],
  providers: [MonitoringProbes, MonitoringRepo, MonitoringService],
})
export class MonitoringModule {}
