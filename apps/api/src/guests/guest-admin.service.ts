// -- Imports bibliothèques --
import type { GuestAdminView } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { GuestAccountRepo } from './guest-account.repo.js'
import { toGuestAccount } from './guest-views.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { SessionService } from '../session/session.service.js'
import { SettingsService } from '../settings/settings.service.js'

/**
 * Administration des invités de l'instance : l'interrupteur général, tous les comptes invités et leurs partages, la
 * désactivation (sessions fermées sur le champ, partages inertes), la réactivation et la suppression (partages
 * retirés, commentaires gardés sous un auteur supprimé, adresse libérée pour un autre compte).
 */
@Injectable()
export class GuestAdminService {
  constructor(
    private readonly accounts: GuestAccountRepo,
    private readonly sessions: SessionService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  async view(): Promise<GuestAdminView> {
    return {
      enabled: (await this.settings.value('guests.enabled')) === true,
      guests: (await this.accounts.list(new Date())).map(toGuestAccount),
      scopeChoices: await this.accounts.scopeChoices(),
    }
  }

  /** Éteindre ferme d'un coup l'accès de tous les invités : la garde de session refuse leurs sessions à la requête suivante. */
  async setSwitch(caller: AuthzCaller, enabled: boolean): Promise<GuestAdminView> {
    await this.settings.apply([{ key: 'guests.enabled', value: enabled }], caller.userId)
    await this.audit.record({
      actorId: caller.userId,
      action: 'guest.instance_switch',
      targetType: 'setting',
      targetId: 'guests.enabled',
      data: { enabled },
    })

    return this.view()
  }

  async deactivate(caller: AuthzCaller, guestId: string): Promise<GuestAdminView> {
    if (!(await this.accounts.setStatus(guestId, 'deactivated'))) {
      throw new NotFoundException()
    }
    const revokedSessions = await this.sessions.destroyAll(guestId)
    await this.record(caller, 'guest.deactivated', guestId, { revokedSessions })

    return this.view()
  }

  async activate(caller: AuthzCaller, guestId: string): Promise<GuestAdminView> {
    if (!(await this.accounts.setStatus(guestId, 'active'))) {
      throw new NotFoundException()
    }
    await this.record(caller, 'guest.activated', guestId, {})

    return this.view()
  }

  async remove(caller: AuthzCaller, guestId: string): Promise<void> {
    await this.sessions.destroyAll(guestId)
    if (!(await this.accounts.remove(guestId))) {
      throw new NotFoundException()
    }
    await this.record(caller, 'guest.deleted', guestId, {})
  }

  private async record(
    caller: AuthzCaller,
    action: string,
    guestId: string,
    data: Record<string, number>,
  ): Promise<void> {
    await this.audit.record({
      actorId: caller.userId,
      action,
      targetType: 'user',
      targetId: guestId,
      data,
    })
  }
}
