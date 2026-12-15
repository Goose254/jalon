// -- Imports bibliothèques --
import type { GuestScopeView } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { GuestScopeRepo } from './guest-scope.repo.js'
import type { GuestScopeRef } from './guest-scope.repo.js'
import { toScopeGuest } from './guest-views.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { GuestSwitchService } from '../settings/guest-switch.service.js'

/**
 * Les invités d'un projet ou d'un espace autonome vus par qui les gère : l'interrupteur de la portée et les invités que
 * l'administration de l'instance y a rattachés, avec leurs partages. Créer un compte invité et le rattacher relèvent de
 * l'instance (`GuestAdminService`), jamais de la portée. Toutes les routes exigent `project.guests.manage`.
 */
@Injectable()
export class GuestScopeService {
  constructor(
    private readonly scopes: GuestScopeRepo,
    private readonly audit: AuditService,
    private readonly guestSwitch: GuestSwitchService,
  ) {}

  async view(scope: GuestScopeRef): Promise<GuestScopeView> {
    const enabled = await this.switchOf(scope)
    const instanceEnabled = await this.guestSwitch.enabled()

    return {
      instanceEnabled,
      enabled,
      guests: instanceEnabled
        ? (await this.scopes.scopeGuests(scope, new Date())).map(toScopeGuest)
        : [],
    }
  }

  /** Allumer demande l'interrupteur de l'instance ; éteindre se fait toujours et rend inertes les partages de la portée. */
  async setSwitch(
    caller: AuthzCaller,
    scope: GuestScopeRef,
    enabled: boolean,
  ): Promise<GuestScopeView> {
    await this.switchOf(scope)
    if (enabled && !(await this.guestSwitch.enabled())) {
      throw conflict('guests_disabled')
    }
    await this.scopes.setSwitch(scope, enabled)
    await this.audit.record({
      actorId: caller.userId,
      action: 'guest.scope_switch',
      targetType: scope.kind,
      targetId: scope.kind === 'project' ? scope.projectId : scope.spaceId,
      data: { enabled },
    })

    return this.view(scope)
  }

  /** L'interrupteur de la portée ; 404 pour un projet inconnu ou un espace qui n'est pas autonome. */
  private async switchOf(scope: GuestScopeRef): Promise<boolean> {
    const enabled = await this.scopes.switchOf(scope)
    if (enabled === null) {
      throw new NotFoundException()
    }

    return enabled
  }
}
