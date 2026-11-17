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
import { AttachmentService } from './attachment.service.js'
import type { AttachmentView } from './attachment.types.js'
import { downloadHeaders } from './download.js'
import { resourceId } from '../admin/admin-params.js'
import { issueNumber } from '../issues/issue-params.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const PROJECT = { project: 'params.projectId' } as const

/** Pièces jointes d'un ticket : liste, envoi, contenu et suppression. */
@Controller('projects/:projectId/issues/:number/attachments')
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentService) {}

  @RequirePermission('project.read', PROJECT)
  @Get()
  async list(
    @Param('projectId') projectId: string,
    @Param('number') number: string,
  ): Promise<{ attachments: AttachmentView[] }> {
    return { attachments: await this.attachments.list(projectId, issueNumber(number)) }
  }

  // Un fichier par requête, en multipart : le corps n'est jamais lu par l'analyseur JSON.
  @RequirePermission('issue.attach', PROJECT)
  @Post()
  upload(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Req() request: Request,
  ): Promise<AttachmentView> {
    return this.attachments.upload(principal, projectId, issueNumber(number), request)
  }

  // La lecture du projet est vérifiée à chaque requête par la garde : aucune adresse ne sert un fichier par elle-même.
  @RequirePermission('project.read', PROJECT)
  @Get(':attachmentId/content')
  async content(
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Param('attachmentId') attachmentId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { record, stream } = await this.attachments.open(
      projectId,
      issueNumber(number),
      resourceId(attachmentId),
    )
    const { type, disposition, headers } = downloadHeaders(record.contentType, record.fileName)
    for (const [name, value] of Object.entries(headers)) {
      response.setHeader(name, value)
    }

    return new StreamableFile(stream, { type, disposition, length: record.size })
  }

  // Le droit dépend du déposant : le service le décide, la route n'exige que la lecture.
  @RequirePermission('project.read', PROJECT)
  @Delete(':attachmentId')
  @HttpCode(204)
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId') projectId: string,
    @Param('number') number: string,
    @Param('attachmentId') attachmentId: string,
  ): Promise<void> {
    return this.attachments.remove(
      principal,
      projectId,
      issueNumber(number),
      resourceId(attachmentId),
    )
  }
}
