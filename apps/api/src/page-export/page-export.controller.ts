// -- Imports bibliothèques --
import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common'
import type { Response } from 'express'

// -- Imports internes --
import { PageExportService } from './page-export.service.js'
import { contentDisposition } from '../attachments/file-name.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

/** Export d'une page en Markdown, servi en téléchargement. */
@Controller('pages/:pageId')
export class PageExportController {
  constructor(private readonly exports: PageExportService) {}

  @RequirePermission('page.read', { page: 'params.pageId' })
  @Get('export.md')
  async markdown(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { fileName, markdown } = await this.exports.export(principal, pageId)
    const body = Buffer.from(markdown, 'utf8')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Cache-Control', 'private, no-store')

    return new StreamableFile(body, {
      type: 'text/markdown; charset=utf-8',
      disposition: contentDisposition('attachment', fileName),
      length: body.length,
    })
  }
}
