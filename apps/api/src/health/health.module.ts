// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { HealthController } from './health.controller.js'
import { HealthService } from './health.service.js'

@Module({
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
