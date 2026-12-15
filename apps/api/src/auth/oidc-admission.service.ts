// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { AccessRequestService } from '../identity/access-request.service.js'
import { ExternalIdentityRepo } from '../identity/external-identity.repo.js'
import { InvitationService } from '../identity/invitation.service.js'
import type { OpenInvitation } from '../identity/invitation.types.js'
import type { OidcFailureReason, OidcProfile } from '../oidc/oidc.types.js'
import { SettingsService } from '../settings/settings.service.js'

const PROVIDER = 'gitlab'

/** Comment l'identité a été admise : déjà connue, invitation du jeton ou invitation retrouvée par l'adresse. */
export type AdmissionVia = 'identity' | 'invitation' | 'invitation_email'

export type Admission =
  | { kind: 'session'; userId: string; via: AdmissionVia }
  | { kind: 'request'; requestId: string; repeated: boolean }
  | { kind: 'refused'; reason: OidcFailureReason; userId?: string }

/**
 * Décide du sort d'une identité vérifiée du fournisseur. Seules trois voies ouvrent une session : une
 * identité déjà rattachée à un compte actif, ou une invitation en attente pour l'adresse confirmée. Une
 * adresse qui coïncide avec un compte local actif ne rattache rien : celui qui contrôle le compte du
 * fournisseur ne prend pas pour autant le compte local. Il en va de même d'un compte invité, sans aucune différence
 * visible du dehors : l'invitation d'un invité ne s'accepte jamais par le fournisseur, et l'approbation d'une demande
 * à son adresse est un conflit. Tout autre cas devient une demande d'accès, sauf si l'instance a désactivé les demandes.
 */
@Injectable()
export class OidcAdmissionService {
  constructor(
    private readonly identities: ExternalIdentityRepo,
    private readonly invitations: InvitationService,
    private readonly requests: AccessRequestService,
    private readonly settings: SettingsService,
  ) {}

  async admit(profile: OidcProfile, invitationToken: string | null): Promise<Admission> {
    const known = await this.identities.findUser(PROVIDER, profile.subject)
    if (known !== null) {
      if (known.status === 'active') {
        return { kind: 'session', userId: known.id, via: 'identity' }
      }

      return {
        kind: 'refused',
        reason: known.status === 'deactivated' ? 'account_deactivated' : 'account_not_admitted',
        userId: known.id,
      }
    }

    const carried = await this.carriedInvitation(invitationToken, profile.email)
    if (carried !== null) {
      return this.accept(carried, 'invitation', profile)
    }
    const waiting = await this.invitations.findOpenByEmail(profile.email)
    if (waiting !== null) {
      return this.accept(waiting, 'invitation_email', profile)
    }

    // Réglage de l'instance : sans demande d'accès, une identité inconnue est refusée.
    if (!((await this.settings.value('oidc.accessRequests')) ?? true)) {
      return { kind: 'refused', reason: 'account_not_admitted' }
    }
    const recorded = await this.requests.record({
      provider: PROVIDER,
      subject: profile.subject,
      email: profile.email,
      name: profile.name,
      username: profile.username,
    })
    if (recorded.kind === 'refused') {
      return { kind: 'refused', reason: 'access_request_refused' }
    }

    return { kind: 'request', requestId: recorded.id, repeated: recorded.kind === 'pending' }
  }

  /** L'invitation du jeton, seulement si elle vise l'adresse confirmée par le fournisseur. */
  private async carriedInvitation(
    token: string | null,
    email: string,
  ): Promise<OpenInvitation | null> {
    if (token === null) {
      return null
    }
    const invitation = await this.invitations.findOpenByToken(token)

    return invitation !== null && invitation.purpose === 'invite' && invitation.email === email
      ? invitation
      : null
  }

  private async accept(
    invitation: OpenInvitation,
    via: AdmissionVia,
    profile: OidcProfile,
  ): Promise<Admission> {
    const accepted = await this.invitations.accept(invitation, new Date(), {
      provider: PROVIDER,
      subject: profile.subject,
      username: profile.username,
    })

    return accepted
      ? { kind: 'session', userId: invitation.userId, via }
      : { kind: 'refused', reason: 'account_not_admitted', userId: invitation.userId }
  }
}
