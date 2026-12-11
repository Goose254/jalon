// -- Imports bibliothèques --
import { Controller, Get, Header, Param, Query, StreamableFile } from '@nestjs/common'

// -- Imports internes --
import { TimeReportService } from './time-report.service.js'
import { timeExportQuery, timeReportQuery } from './time.schemas.js'
import type { TimeReport } from './time.types.js'
import { contentDisposition } from '../attachments/file-name.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Rapport de temps d'un projet : lisible par qui lit le projet (son propre temps), export sous `project.time.report`. */
@Controller('projects/:projectId/reports/time')
export class TimeReportController {
  constructor(private readonly reports: TimeReportService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  report(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<TimeReport> {
    return this.reports.report(principal, projectId, parseBody(timeReportQuery, query))
  }

  @RequirePermission('project.time.report', PROJECT)
  @Get('export')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<StreamableFile> {
    const file = await this.reports.export(principal, projectId, parseBody(timeExportQuery, query))

    return new StreamableFile(file.stream, {
      type: 'text/csv; charset=utf-8',
      disposition: contentDisposition('attachment', file.fileName),
    })
  }
}
