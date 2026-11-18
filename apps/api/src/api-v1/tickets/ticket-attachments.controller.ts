// -- Imports bibliothèques --
import { Get, Param, Res, StreamableFile } from '@nestjs/common'
import type { Response } from 'express'
import { z } from 'zod'

// -- Imports internes --
import { attachmentPageSchema, toAttachment } from './comment.dto.js'
import { resourceId } from '../../admin/admin-params.js'
import { AttachmentService } from '../../attachments/attachment.service.js'
import { downloadHeaders } from '../../attachments/download.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { RequirePermission } from '../../security/route-markers.js'
import { V1Access } from '../core/access.service.js'
import { ApiV1, Operation, V1Query } from '../core/operation.js'
import { paginateList, pagingQuery } from '../core/pagination.js'

const TAG = 'Tickets'

const list = {
  id: 'listTicketAttachments',
  summary: 'List the attachments of a ticket',
  tag: TAG,
  query: pagingQuery,
  response: attachmentPageSchema,
  errors: [400, 404],
} as const

const download = {
  id: 'downloadTicketAttachment',
  summary: 'Download an attachment',
  description:
    'The file itself. Anything but a common raster image is served as `application/octet-stream`.',
  tag: TAG,
  alternates: [{ contentType: 'application/octet-stream', description: 'The file content.' }],
  errors: [404],
} as const

/** Pièces jointes d'un ticket : liste et téléchargement. */
@ApiV1('tickets/:key/attachments')
export class TicketAttachmentsController {
  constructor(
    private readonly access: V1Access,
    private readonly attachments: AttachmentService,
  ) {}

  @RequirePermission('project.read', { ticketRef: 'params.key' })
  @Operation(list)
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
    @V1Query() query: z.infer<typeof pagingQuery>,
  ): Promise<{ items: ReturnType<typeof toAttachment>[]; nextCursor: string | null }> {
    const { projectId, number } = await this.access.ticket(principal, key, 'project.read')
    const page = paginateList(
      await this.attachments.list(projectId, number),
      query,
      (item) => item.id,
    )

    return { items: page.items.map(toAttachment), nextCursor: page.nextCursor }
  }

  @RequirePermission('project.read', { ticketRef: 'params.key' })
  @Operation(download)
  @Get(':attachmentId/content')
  async content(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
    @Param('attachmentId') attachmentId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { projectId, number } = await this.access.ticket(principal, key, 'project.read')
    const { record, stream } = await this.attachments.open(
      projectId,
      number,
      resourceId(attachmentId),
    )
    const { type, disposition, headers } = downloadHeaders(record.contentType, record.fileName)
    for (const [name, value] of Object.entries(headers)) {
      response.setHeader(name, value)
    }

    return new StreamableFile(stream, { type, disposition, length: record.size })
  }
}
