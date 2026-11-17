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
import { NotificationService } from './notification.service.js'
import type { NotificationPage } from './notification.types.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/** Les notifications du compte connecté ; celles d'un ticket qu'il ne lit plus sont écartées à la lecture. */
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationService) {}

  @Authenticated()
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<NotificationPage> {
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
  @Get('unread-count')
  async unreadCount(@CurrentPrincipal() principal: Principal): Promise<{ count: number }> {
    return { count: await this.notifications.unreadCount(principal.userId) }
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
