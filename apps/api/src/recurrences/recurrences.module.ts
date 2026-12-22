// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { RecurrenceCoreModule } from './recurrence-core.module.js'
import { RecurrenceService } from './recurrence.service.js'
import { RecurrencesController } from './recurrences.controller.js'
import { ProjectsModule } from '../projects/projects.module.js'

/** Les tickets récurrents dans l'API : leurs routes. */
@Module({
  imports: [RecurrenceCoreModule, ProjectsModule],
  providers: [RecurrenceService],
  controllers: [RecurrencesController],
})
export class RecurrencesModule {}
