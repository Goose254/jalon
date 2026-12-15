// -- Imports bibliothèques --
import { GUESTS_PER_SCOPE_MAX } from '@jalon/shared'
import type { GuestInviteInput, GuestScopeRefInput } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { GuestAccountRepo } from './guest-account.repo.js'
import { GuestMailService } from './guest-mail.service.js'
import { GuestScopeRepo } from './guest-scope.repo.js'
import type { GuestScopeRef } from './guest-scope.repo.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { InvitationError, InvitationService } from '../identity/invitation.service.js'
import { GuestSwitchService } from '../settings/guest-switch.service.js'

const toScope = (input: GuestScopeRefInput): GuestScopeRef =>
  input.kind === 'project'
    ? { kind: 'project', projectId: input.id }
    : { kind: 'space', spaceId: input.id }

const auditScope = (scope: GuestScopeRef): { projectId: string } | { spaceId: string } =>
  scope.kind === 'project' ? { projectId: scope.projectId } : { spaceId: scope.spaceId }

/**
 * Création des comptes invités et rattachement aux projets et espaces : des gestes de l'instance
 * (`instance.users.manage`), jamais d'une portée. Qui gère les invités d'un projet ne crée aucun compte, n'éprouve aucune
 * adresse et ne voit que les invités rattachés à son projet. Tout exige l'interrupteur de l'instance.
 */
@Injectable()
export class GuestEnrolmentService {
  constructor(
    private readonly accounts: GuestAccountRepo,
    private readonly scopes: GuestScopeRepo,
    private readonly invitations: InvitationService,
    private readonly mail: GuestMailService,
    private readonly audit: AuditService,
    private readonly guestSwitch: GuestSwitchService,
  ) {}

  /**
   * Invite un invité : un compte invité est créé (ou un compte invité existant réutilisé) par le mécanisme
   * d'invitation, puis rattaché aux portées choisies. Une adresse déjà portée par une personne, un compte de service
   * ou un invité désactivé est refusée par un seul motif.
   */
  async invite(caller: AuthzCaller, input: GuestInviteInput): Promise<string> {
    await this.requireEnabled()
    const scopes = input.scopes.map(toScope)
    for (const scope of scopes) {
      await this.requireScope(scope)
    }
    const email = input.email.trim().toLowerCase()
    const owner = await this.accounts.ownerOf(email)
    if (owner.kind === 'other' || (owner.kind === 'guest' && owner.status === 'deactivated')) {
      throw conflict('guest_email_refused')
    }
    let guestId = owner.kind === 'guest' ? owner.id : null
    if (owner.kind === 'none' || (owner.kind === 'guest' && owner.status === 'invited')) {
      try {
        const issued = await this.invitations.create({
          email,
          displayName: input.displayName,
          invitedById: caller.userId,
          kind: 'guest',
        })
        guestId = issued.userId
      } catch (error) {
        if (error instanceof InvitationError) {
          throw conflict('guest_email_refused')
        }
        throw error
      }
    }
    if (guestId === null) {
      throw conflict('guest_email_refused')
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'guest.invited',
      targetType: 'user',
      targetId: guestId,
      data: {},
    })
    // Le courriel d'invitation suffit à un compte neuf ; un compte déjà actif apprend chaque nouveau rattachement.
    const announce = owner.kind === 'guest' && owner.status === 'active'
    for (const scope of scopes) {
      await this.link(caller, guestId, scope, announce)
    }

    return guestId
  }

  /** Rattache un invité existant (actif ou en attente d'activation) à un projet ou un espace autonome. */
  async attach(caller: AuthzCaller, guestId: string, input: GuestScopeRefInput): Promise<void> {
    await this.requireEnabled()
    const scope = toScope(input)
    await this.requireScope(scope)
    const guest = await this.scopes.guestOf(guestId)
    if (guest === null) {
      throw new NotFoundException()
    }
    if (guest.status === 'deactivated') {
      throw conflict('guest_inactive')
    }
    await this.link(caller, guestId, scope, true)
  }

  /** Détache l'invité de la portée et révoque d'un bloc tous ses partages qui y vivent. */
  async detach(caller: AuthzCaller, guestId: string, input: GuestScopeRefInput): Promise<void> {
    const scope = toScope(input)
    const revoked = await this.scopes.removeGuest(guestId, scope, new Date())
    if (revoked === null) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'guest.removed_from_scope',
      targetType: 'user',
      targetId: guestId,
      data: { ...auditScope(scope), revokedShares: revoked },
    })
  }

  /** Rattache, audite, et prévient l'invité dans sa langue quand `announce` (et qu'il accepte les courriels). */
  private async link(
    caller: AuthzCaller,
    guestId: string,
    scope: GuestScopeRef,
    announce: boolean,
  ): Promise<void> {
    if (await this.scopes.isScopeGuest(guestId, scope)) {
      return
    }
    if ((await this.scopes.countScopeGuests(scope)) >= GUESTS_PER_SCOPE_MAX) {
      throw conflict('guest_limit')
    }
    await this.scopes.addGuest(guestId, scope, caller.userId)
    await this.audit.record({
      actorId: caller.userId,
      action: 'guest.attached',
      targetType: 'user',
      targetId: guestId,
      data: auditScope(scope),
    })
    const guest = await this.scopes.guestOf(guestId)
    const name = await this.accounts.scopeName(scope)
    if (announce && guest !== null && name !== null) {
      await this.mail.attached(guest, name)
    }
  }

  private async requireEnabled(): Promise<void> {
    if (!(await this.guestSwitch.enabled())) {
      throw conflict('guests_disabled')
    }
  }

  /** 404 pour un projet inconnu ou archivé, un espace inconnu, archivé ou qui n'est pas autonome. */
  private async requireScope(scope: GuestScopeRef): Promise<void> {
    if ((await this.accounts.scopeName(scope)) === null) {
      throw new NotFoundException()
    }
  }
}
