// -- Imports bibliothèques --
import { Controller, Get, Header, Param, Query, StreamableFile } from '@nestjs/common'

// -- Imports internes --
import { IssueExportService } from './issue-export.service.js'
import { contentDisposition } from '../../attachments/file-name.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Export de la liste des tickets d'un projet. */
@Controller('projects/:projectId/exports/issues')
export class ExportController {
  constructor(private readonly exports: IssueExportService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Query() query: unknown,
  ): Promise<StreamableFile> {
    const file = await this.exports.export(principal, projectId, query)

    return new StreamableFile(file.stream, {
      type: file.contentType,
      disposition: contentDisposition('attachment', file.fileName),
    })
  }
}
