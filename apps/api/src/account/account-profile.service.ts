// -- Imports bibliothèques --
import { composeDisplayName } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { AccountEmailService } from './account-email.service.js'
import type { EmailChangeAvailability } from './account-email.service.js'
import type { ProfileBody } from './account-profile.schemas.js'
import { AuditService } from '../audit/audit.service.js'
import { CredentialSummaryService } from '../credentials/credential-summary.service.js'
import { ExternalIdentityRepo } from '../identity/external-identity.repo.js'
import { UserProfileRepo } from '../identity/user-profile.repo.js'
import type { UserPreferences, UserProfile } from '../identity/user-profile.types.js'
import type { Principal } from '../security/principal.js'

/** Le profil tel que la page « Profil » le montre : lecture seule pour le résumé, modifiable pour le reste. */
export type ProfileView = UserProfile & {
  memberSince: Date
  signIn: {
    password: boolean
    authenticator: boolean
    passkeys: number
    provider: { linked: boolean; username: string | null }
  }
  instanceRoles: string[]
  emailChange: EmailChangeAvailability
}

/**
 * Profil et préférences d'affichage du compte connecté. Une personne ne lit et ne change que les siens : l'identité
 * vient toujours de la session, jamais de la requête. Le nom d'affichage est recalculé à chaque changement de
 * prénom, de nom ou de nom choisi ; partout ailleurs il est lu sur le compte, il n'en existe aucune copie hors du journal.
 */
@Injectable()
export class AccountProfileService {
  constructor(
    private readonly profiles: UserProfileRepo,
    private readonly summaries: CredentialSummaryService,
    private readonly identities: ExternalIdentityRepo,
    private readonly emails: AccountEmailService,
    private readonly audit: AuditService,
  ) {}

  async view(principal: Principal): Promise<ProfileView> {
    const profile = await this.profiles.findProfile(principal.userId)
    if (profile === null) {
      throw new NotFoundException()
    }
    const [factors, identity, instanceRoles, emailChange] = await Promise.all([
      this.summaries.of(principal.userId),
      this.identities.findOf(principal.userId, 'gitlab'),
      this.profiles.instanceRoleNames(principal.userId),
      this.emails.availability(principal),
    ])

    return {
      ...profile,
      memberSince: profile.createdAt,
      signIn: {
        password: factors.passwordSet,
        authenticator: factors.totpEnrolled,
        passkeys: factors.passkeyCount,
        provider: { linked: identity !== null, username: identity?.username ?? null },
      },
      instanceRoles,
      emailChange,
    }
  }

  async update(principal: Principal, change: ProfileBody, ip: string | null): Promise<ProfileView> {
    const current = await this.profiles.findProfile(principal.userId)
    if (current === null) {
      throw new NotFoundException()
    }
    const firstName = change.firstName ?? current.firstName
    const lastName = change.lastName ?? current.lastName
    const preferredName =
      change.preferredName === undefined ? current.preferredName : change.preferredName
    await this.profiles.updateProfile(principal.userId, {
      ...change,
      displayName: composeDisplayName(firstName, lastName, preferredName),
    })
    await this.audit.record({
      actorId: principal.userId,
      action: 'account.profile.updated',
      targetType: 'user',
      targetId: principal.userId,
      data: { fields: Object.keys(change).sort().join(',') },
      ip,
    })

    return this.view(principal)
  }

  async preferences(principal: Principal): Promise<UserPreferences> {
    const preferences = await this.profiles.findPreferences(principal.userId)
    if (preferences === null) {
      throw new NotFoundException()
    }

    return preferences
  }

  async updatePreferences(
    principal: Principal,
    change: Partial<UserPreferences>,
    ip: string | null,
  ): Promise<UserPreferences> {
    const updated = await this.profiles.updatePreferences(principal.userId, change)
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: principal.userId,
      action: 'account.preferences.updated',
      targetType: 'user',
      targetId: principal.userId,
      data: { fields: Object.keys(change).sort().join(',') },
      ip,
    })

    return updated
  }
}
