// -- Imports bibliothèques --
import { Body, Controller, Get, Patch } from '@nestjs/common'

// -- Imports internes --
import { NotificationPreferenceService } from './notification-preference.service.js'
import { preferencesBody } from './notification.schemas.js'
import type { NotificationPreferences } from './notification.types.js'
import { AuditService } from '../audit/audit.service.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/**
 * Préférences de notification du compte connecté : pour chaque événement, l'application et le courriel, et le résumé
 * quotidien. Chacun ne lit et ne change que les siennes.
 */
@Controller('account/notifications')
export class NotificationPreferencesController {
  constructor(
    private readonly preferences: NotificationPreferenceService,
    private readonly audit: AuditService,
  ) {}

  @Authenticated()
  @Get()
  get(@CurrentPrincipal() principal: Principal): Promise<NotificationPreferences> {
    return this.preferences.view(principal.userId)
  }

  @Authenticated()
  @Patch()
  async update(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
  ): Promise<NotificationPreferences> {
    const view = await this.preferences.update(principal.userId, parseBody(preferencesBody, body))
    await this.audit.record({
      actorId: principal.userId,
      action: 'account.notifications.updated',
      targetType: 'user',
      targetId: principal.userId,
    })

    return view
  }
}
