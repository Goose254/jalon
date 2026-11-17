// -- Imports bibliothèques --
import { Body, Controller, Get, Patch } from '@nestjs/common'

// -- Imports internes --
import { NotificationRepo } from './notification.repo.js'
import { preferencesBody } from './notification.schemas.js'
import type { NotificationPreferences } from './notification.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/** Courriels de notification du compte connecté : un pour une attribution, un pour une mention, actifs par défaut. */
@Controller('account/notifications')
export class NotificationPreferencesController {
  constructor(private readonly notifications: NotificationRepo) {}

  @Authenticated()
  @Get()
  get(@CurrentPrincipal() principal: Principal): Promise<NotificationPreferences> {
    return this.notifications.preferences(principal.userId)
  }

  @Authenticated()
  @Patch()
  update(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
  ): Promise<NotificationPreferences> {
    return this.notifications.setPreferences(principal.userId, parseBody(preferencesBody, body))
  }
}
