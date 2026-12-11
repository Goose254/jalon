// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { CalendarController } from './calendar.controller.js'
import { CalendarRepo } from './calendar.repo.js'
import { CalendarService } from './calendar.service.js'
import { ProjectsModule } from '../projects/projects.module.js'

/** Le calendrier des tickets d'un projet et de l'appelant, et son export iCalendar. */
@Module({
  imports: [ProjectsModule],
  providers: [CalendarRepo, CalendarService],
  controllers: [CalendarController],
})
export class CalendarModule {}
