// -- Imports bibliothèques --
import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common'

// -- Imports internes --
import { notificationsQuery } from './notification.schemas.js'
import { PageNotificationService } from './page-notification.service.js'
import type { PageNotificationPage } from './page-notification.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/** Les mentions de page du compte connecté ; celles d'une page qu'il ne lit plus sont écartées à la lecture. */
@Controller('page-notifications')
export class PageNotificationsController {
  constructor(private readonly notifications: PageNotificationService) {}

  @Authenticated()
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<PageNotificationPage> {
    const { unread, cursor, limit } = parseBody(notificationsQuery, query)
    const page = await this.notifications.list(principal.userId, {
      unread: unread === 'true',
      cursor,
      limit,
    })
    if (page === null) {
      throw new BadRequestException('Requête invalide.')
    }

    return page
  }

  @Authenticated()
  @Post('read-all')
  @HttpCode(200)
  async readAll(@CurrentPrincipal() principal: Principal): Promise<{ marked: number }> {
    return { marked: await this.notifications.markAllRead(principal.userId) }
  }

  /** Une notification d'un autre compte est inconnue (404). */
  @Authenticated()
  @Post(':id/read')
  @HttpCode(204)
  async read(@CurrentPrincipal() principal: Principal, @Param('id') id: string): Promise<void> {
    if (!(await this.notifications.markRead(principal.userId, resourceId(id)))) {
      throw new NotFoundException()
    }
  }
}
