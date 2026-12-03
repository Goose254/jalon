// -- Imports bibliothèques --
import { composeDisplayName, keysValidInScope } from '@jalon/shared'
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { AuditService } from '../audit/audit.service.js'
import { AuthzRepo } from '../authz/authz.repo.js'
import { AuthzService } from '../authz/authz.service.js'
import { GrantPolicy } from '../authz/grant-policy.js'
import { CredentialSummaryService } from '../credentials/credential-summary.service.js'
import type { CredentialSummary } from '../credentials/credential.types.js'
import { InvitationError, InvitationService } from '../identity/invitation.service.js'
import type { IssuedInvitation } from '../identity/invitation.types.js'
import { UserProfileRepo } from '../identity/user-profile.repo.js'
import { UserRepo } from '../identity/user.repo.js'
import type {
  StatusCounts,
  UserChange,
  UserFilter,
  UserListItem,
  UserRecord,
} from '../identity/user.types.js'
import { ConnectionService } from '../oauth/connection.service.js'
import { SessionService } from '../session/session.service.js'
import type { SessionSummary } from '../session/session.types.js'

export type UserDetail = {
  user: UserListItem
  factors: CredentialSummary
  sessions: SessionSummary[]
}

/** Ce qu'un administrateur peut changer du profil d'une personne. */
export type AdminProfileChange = {
  firstName?: string
  lastName?: string
  jobTitle?: string | null
  email?: string
}

/** Refus d'un changement incompatible avec l'état du compte ; le corps ne dit rien de plus. */
export const stateConflict = (): ConflictException =>
  new ConflictException({ statusCode: 409, message: 'Action impossible dans cet état.' })

/**
 * Actions d'un administrateur sur les comptes. Chaque règle de protection (soi-même, dernier
 * administrateur actif, état du compte) est appliquée ici ou dans la transaction du dépôt, jamais
 * seulement par l'interface.
 */
@Injectable()
export class UserAdminService {
  constructor(
    private readonly users: UserRepo,
    private readonly sessions: SessionService,
    private readonly invitations: InvitationService,
    private readonly summaries: CredentialSummaryService,
    private readonly audit: AuditService,
    private readonly authz: AuthzService,
    private readonly policy: GrantPolicy,
    private readonly authzRepo: AuthzRepo,
    private readonly connections: ConnectionService,
    private readonly profiles: UserProfileRepo,
  ) {}

  async list(filter: UserFilter): Promise<{ users: UserListItem[]; counts: StatusCounts }> {
    const [users, counts] = await Promise.all([this.users.list(filter), this.users.countByStatus()])

    return { users, counts }
  }

  async detail(id: string): Promise<UserDetail> {
    const user = await this.users.findListItem(id)
    if (user === null) {
      throw new NotFoundException()
    }
    const [factors, sessions] = await Promise.all([this.summaries.of(id), this.sessions.list(id)])

    return { user, factors, sessions }
  }

  async deactivate(id: string, actorId: string): Promise<UserRecord> {
    if (id === actorId) {
      throw stateConflict()
    }
    await this.assertMayActOn(id, actorId)
    const user = await this.change(id, { status: 'deactivated' })
    const revokedSessions = await this.sessions.destroyAll(id)
    const revokedConnections = await this.connections.revokeAll(id, {
      actorId,
      reason: 'deactivated',
    })
    await this.record(actorId, 'user.deactivate', id, { revokedSessions, revokedConnections })

    return user
  }

  async reactivate(id: string, actorId: string): Promise<UserRecord> {
    await this.assertMayActOn(id, actorId)
    const user = await this.change(id, { status: 'active' })
    await this.record(actorId, 'user.reactivate', id)

    return user
  }

  async setInstanceAdmin(
    id: string,
    isInstanceAdmin: boolean,
    actorId: string,
  ): Promise<UserRecord> {
    await this.assertHoldsEveryInstanceKey(actorId)
    if (id === actorId && !isInstanceAdmin) {
      throw stateConflict()
    }
    const user = await this.change(id, { isInstanceAdmin })
    await this.record(actorId, 'user.admin_change', id, { isInstanceAdmin })

    return user
  }

  /** Lien de réinitialisation d'un compte actif ; un compte invité ou désactivé n'en reçoit pas. */
  async resetLink(id: string, actorId: string): Promise<IssuedInvitation> {
    await this.assertMayActOn(id, actorId)
    const user = await this.users.findById(id)
    if (user === null) {
      throw new NotFoundException()
    }
    if (user.status !== 'active') {
      throw stateConflict()
    }
    try {
      return await this.invitations.createReset({ email: user.email, requestedById: actorId })
    } catch (error) {
      if (error instanceof InvitationError) {
        throw stateConflict()
      }
      throw error
    }
  }

  async revokeAllSessions(id: string, actorId: string): Promise<number> {
    await this.assertMayActOn(id, actorId)
    await this.requireUser(id)
    const revoked = await this.sessions.destroyAll(id)
    const revokedConnections = await this.connections.revokeAll(id, {
      actorId,
      reason: 'sessions_revoked',
    })
    await this.record(actorId, 'user.sessions_revoked', id, { revoked, revokedConnections })

    return revoked
  }

  /** Révoque une session de ce compte, désignée par sa référence ; une référence d'un autre compte est inconnue. */
  async revokeSession(id: string, ref: string, actorId: string): Promise<void> {
    await this.assertMayActOn(id, actorId)
    await this.requireUser(id)
    if (!(await this.sessions.destroyByRef(id, ref))) {
      throw new NotFoundException()
    }
    await this.record(actorId, 'user.session_revoked', id)
  }

  /**
   * Prénom, nom, intitulé et adresse d'une personne, par un administrateur. Un compte administrateur de l'instance n'est
   * touché que par qui tient toutes les clés d'instance, son adresse comprise. Une nouvelle adresse est un nouvel
   * identifiant : les sessions et les assistants du compte sont fermés, et une adresse prise par un autre compte est refusée.
   */
  async changeProfile(
    id: string,
    change: AdminProfileChange,
    actorId: string,
  ): Promise<UserListItem> {
    await this.assertMayActOn(id, actorId)
    const current = await this.profiles.findProfile(id)
    if (current === null) {
      throw new NotFoundException()
    }
    const firstName = change.firstName ?? current.firstName
    const lastName = change.lastName ?? current.lastName
    const { email, ...fields } = change
    let revoked = 0
    if (email !== undefined && email !== current.email) {
      if ((await this.profiles.applyEmail(id, email)) !== 'changed') {
        throw stateConflict()
      }
      revoked = await this.sessions.destroyAll(id)
      await this.connections.revokeAll(id, { actorId, reason: 'sessions_revoked' })
    }
    await this.profiles.updateProfile(id, {
      ...fields,
      displayName: composeDisplayName(firstName, lastName, current.preferredName),
    })
    await this.record(actorId, 'user.profile_change', id, {
      fields: Object.keys(change).sort().join(','),
      revokedSessions: revoked,
    })
    const item = await this.users.findListItem(id)
    if (item === null) {
      throw new NotFoundException()
    }

    return item
  }

  /** Seul qui tient toutes les clés d'instance fait d'un compte un administrateur : même règle que pour un rôle. */
  async assertHoldsEveryInstanceKey(actorId: string): Promise<void> {
    await this.policy.assertCanGrant({ userId: actorId }, keysValidInScope('instance'))
  }

  /** Un compte administrateur de l'instance n'est touché que par qui tient toutes les clés d'instance. */
  async assertMayActOn(id: string, actorId: string): Promise<void> {
    if ((await this.authzRepo.instanceAdminIdsAmong([id])).has(id)) {
      await this.assertHoldsEveryInstanceKey(actorId)
    }
  }

  /** 404 pour un compte inconnu, ou qui n'est pas une personne. */
  async requireUser(id: string): Promise<void> {
    if ((await this.users.findById(id)) === null) {
      throw new NotFoundException()
    }
  }

  private async change(id: string, change: UserChange): Promise<UserRecord> {
    const result = await this.users.changeAccess(id, change)
    if (result.kind === 'not_found') {
      throw new NotFoundException()
    }
    if (result.kind !== 'changed') {
      throw stateConflict()
    }
    await this.authz.accountChanged(id)

    return result.user
  }

  private record(
    actorId: string,
    action: string,
    targetId: string,
    data?: Record<string, number | boolean | string>,
  ): Promise<void> {
    return this.audit.record({ actorId, action, targetType: 'user', targetId, data })
  }
}
