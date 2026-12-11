// -- Imports bibliothèques --
import { Controller, Get, Header, Param, Query, StreamableFile } from '@nestjs/common'

// -- Imports internes --
import { CalendarService } from './calendar.service.js'
import type { CalendarFile } from './calendar.service.js'
import type { CalendarView } from './calendar.types.js'
import { contentDisposition } from '../attachments/file-name.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

const icsFile = (file: CalendarFile): StreamableFile =>
  new StreamableFile(Buffer.from(file.body, 'utf8'), {
    type: 'text/calendar; charset=utf-8',
    disposition: contentDisposition('attachment', file.fileName),
  })

/**
 * Le calendrier des tickets d'une période (`from`, `to`) et son export iCalendar : celui d'un projet, avec la
 * permission de sa liste, et celui des tickets assignés à l'appelant, borné aux projets qu'il lit. L'export est un
 * fichier ponctuel, servi à une session comme toute lecture.
 */
@Controller()
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @RequirePermission('project.read', PROJECT)
  @Get('projects/:projectId/calendar')
  project(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<CalendarView> {
    return this.calendar.project(principal, projectId, query)
  }

  @RequirePermission('project.read', PROJECT)
  @Get('projects/:projectId/calendar/export')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async exportProject(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<StreamableFile> {
    return icsFile(await this.calendar.export(principal, projectId, query))
  }

  @Authenticated()
  @Get('me/calendar')
  personal(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<CalendarView> {
    return this.calendar.personal(principal, query)
  }

  @Authenticated()
  @Get('me/calendar/export')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async exportPersonal(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<StreamableFile> {
    return icsFile(await this.calendar.export(principal, null, query))
  }
}
