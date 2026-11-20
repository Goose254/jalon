// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { MaintenanceCoreModule } from './maintenance-core.module.js'
import { MaintenanceScheduler } from './maintenance-scheduler.service.js'

@Module({
  imports: [MaintenanceCoreModule],
  providers: [MaintenanceScheduler],
})
export class MaintenanceModule {}
