// -- Imports bibliothèques --
import { guestCommentSchema, guestPreferencesSchema } from '@jalon/shared'
import type {
  GuestCommentView,
  GuestItemView,
  GuestMeView,
  GuestPageView,
  GuestTicketView,
} from '@jalon/shared'
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common'
import type { Response } from 'express'

// -- Imports internes --
import { GuestSurfaceService } from './guest-surface.service.js'
import { resourceId } from '../admin/admin-params.js'
import { downloadHeaders } from '../attachments/download.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated, GuestAllowed } from '../security/route-markers.js'

/** L'invité appelant ; une personne ou un compte de service n'a rien à faire ici et reçoit 403. */
const guestOf = (principal: Principal): string => {
  if (principal.guest !== true) {
    throw new ForbiddenException()
  }

  return principal.userId
}

/**
 * La surface des invités : leur compte, la liste de ce qui leur est partagé, un ticket, ses commentaires visibles,
 * une page et ses images. Chaque route est réservée aux invités et figure au registre `docs/security/guest-surface.md`.
 * Les membres ont leurs propres routes et n'atteignent pas celles-ci.
 */
@Controller('guest')
export class GuestSurfaceController {
  constructor(private readonly surface: GuestSurfaceService) {}

  @Authenticated()
  @GuestAllowed('GST-10')
  @Get('me')
  me(@CurrentPrincipal() principal: Principal): Promise<GuestMeView> {
    return this.surface.me(guestOf(principal))
  }

  @Authenticated()
  @GuestAllowed('GST-11')
  @Patch('me')
  updateMe(@CurrentPrincipal() principal: Principal, @Body() body: unknown): Promise<GuestMeView> {
    return this.surface.updateMe(guestOf(principal), parseBody(guestPreferencesSchema, body))
  }

  @Authenticated()
  @GuestAllowed('GST-12')
  @Get('items')
  async items(@CurrentPrincipal() principal: Principal): Promise<{ items: GuestItemView[] }> {
    return { items: await this.surface.items(guestOf(principal)) }
  }

  @Authenticated()
  @GuestAllowed('GST-13')
  @Get('tickets/:shareId')
  ticket(
    @CurrentPrincipal() principal: Principal,
    @Param('shareId') shareId: string,
  ): Promise<GuestTicketView> {
    return this.surface.ticket(guestOf(principal), resourceId(shareId))
  }

  @Authenticated()
  @GuestAllowed('GST-14')
  @Get('tickets/:shareId/comments')
  async comments(
    @CurrentPrincipal() principal: Principal,
    @Param('shareId') shareId: string,
  ): Promise<{ comments: GuestCommentView[] }> {
    return { comments: await this.surface.comments(guestOf(principal), resourceId(shareId)) }
  }

  @Authenticated()
  @GuestAllowed('GST-15')
  @Post('tickets/:shareId/comments')
  comment(
    @CurrentPrincipal() principal: Principal,
    @Param('shareId') shareId: string,
    @Body() body: unknown,
  ): Promise<GuestCommentView> {
    const guestId = guestOf(principal)

    return this.surface.comment(
      guestId,
      resourceId(shareId),
      parseBody(guestCommentSchema, body).text,
    )
  }

  @Authenticated()
  @GuestAllowed('GST-16')
  @Get('pages/:shareId')
  page(
    @CurrentPrincipal() principal: Principal,
    @Param('shareId') shareId: string,
  ): Promise<GuestPageView> {
    return this.surface.page(guestOf(principal), resourceId(shareId))
  }

  // Ne sert qu'une image raster que la page partagée montre ; tout autre fichier répond 404.
  @Authenticated()
  @GuestAllowed('GST-17')
  @Get('pages/:shareId/files/:fileId')
  async pageFile(
    @CurrentPrincipal() principal: Principal,
    @Param('shareId') shareId: string,
    @Param('fileId') fileId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { record, stream } = await this.surface.pageFile(
      guestOf(principal),
      resourceId(shareId),
      resourceId(fileId),
    )
    const { type, disposition, headers } = downloadHeaders(record.contentType, record.fileName)
    for (const [name, value] of Object.entries(headers)) {
      response.setHeader(name, value)
    }

    return new StreamableFile(stream, { type, disposition, length: record.size })
  }
}
