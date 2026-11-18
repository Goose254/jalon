// -- Imports bibliothèques --
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common'
import type { Request, Response } from 'express'

// -- Imports internes --
import { PageAttachmentService } from './page-attachment.service.js'
import { resourceId } from '../admin/admin-params.js'
import type { AttachmentView } from '../attachments/attachment.types.js'
import { downloadHeaders } from '../attachments/download.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PAGE = { page: 'params.pageId' } as const

/** Pièces jointes d'une page : liste, envoi, contenu, image pour l'éditeur et suppression. */
@Controller('pages/:pageId/attachments')
export class PageAttachmentsController {
  constructor(private readonly attachments: PageAttachmentService) {}

  @RequirePermission('page.read', PAGE)
  @Get()
  async list(@Param('pageId') pageId: string): Promise<{ attachments: AttachmentView[] }> {
    return { attachments: await this.attachments.list(pageId) }
  }

  // Un fichier par requête, en multipart : le corps n'est jamais lu par l'analyseur JSON.
  @RequirePermission('page.edit', PAGE)
  @Post()
  upload(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Req() request: Request,
  ): Promise<AttachmentView> {
    return this.attachments.upload(principal, pageId, request)
  }

  // La lecture de la page est vérifiée à chaque requête par la garde : aucune adresse ne sert un fichier par elle-même.
  @RequirePermission('page.read', PAGE)
  @Get(':attachmentId/content')
  content(
    @Param('pageId') pageId: string,
    @Param('attachmentId') attachmentId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return this.serve(pageId, attachmentId, false, response)
  }

  // Variante pour l'éditeur : ne sert qu'une image raster commune, affichée dans la page ; tout autre fichier répond 404.
  @RequirePermission('page.read', PAGE)
  @Get(':attachmentId/image')
  image(
    @Param('pageId') pageId: string,
    @Param('attachmentId') attachmentId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return this.serve(pageId, attachmentId, true, response)
  }

  // Le droit dépend du déposant : le service le décide, la route n'exige que la lecture.
  @RequirePermission('page.read', PAGE)
  @Delete(':attachmentId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Param('attachmentId') attachmentId: string,
  ): Promise<void> {
    return this.attachments.remove(principal, pageId, resourceId(attachmentId))
  }

  private async serve(
    pageId: string,
    attachmentId: string,
    imageOnly: boolean,
    response: Response,
  ): Promise<StreamableFile> {
    const { record, stream } = await this.attachments.open(
      pageId,
      resourceId(attachmentId),
      imageOnly,
    )
    const { type, disposition, headers } = downloadHeaders(record.contentType, record.fileName)
    for (const [name, value] of Object.entries(headers)) {
      response.setHeader(name, value)
    }

    return new StreamableFile(stream, { type, disposition, length: record.size })
  }
}
