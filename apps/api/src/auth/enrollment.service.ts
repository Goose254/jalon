// -- Imports bibliothèques --
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import type {
  PublicKeyCredentialCreationOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server'
import type { Response } from 'express'

// -- Imports internes --
import type { RequestOrigin } from './request-context.js'
import { SessionOpenerService } from './session-opener.service.js'
import { AuditService } from '../audit/audit.service.js'
import { CredentialRepo } from '../credentials/credential.repo.js'
import type { PasswordProblem } from '../credentials/credential.types.js'
import { PasskeyService } from '../credentials/passkey.service.js'
import type { PasskeyRefusal } from '../credentials/passkey.types.js'
import { PasswordService } from '../credentials/password.service.js'
import { RecoveryCodeService } from '../credentials/recovery-code.service.js'
import { TotpService } from '../credentials/totp.service.js'
import type { TotpEnrollment } from '../credentials/totp.service.js'
import { InvitationService } from '../identity/invitation.service.js'
import type { OpenInvitation } from '../identity/invitation.types.js'
import { UserService } from '../identity/user.service.js'
import type { SignInAccount, UserRecord } from '../identity/user.types.js'
import { ConnectionService } from '../oauth/connection.service.js'
import { PendingService } from '../pending/pending.service.js'
import type { PendingData } from '../pending/pending.types.js'
import { SessionService } from '../session/session.service.js'

/** Enrôlement en cours, relu et revalidé à chaque étape. */
export type EnrollmentState = {
  pendingId: string
  pending: PendingData
  invitation: OpenInvitation
  user: UserRecord
}

/** Une invitation d'invité ne s'accepte que pour un compte invité, une invitation ordinaire que pour une personne. */
const kindMatches = (invitation: OpenInvitation, user: SignInAccount): boolean =>
  invitation.purpose === 'reset' || (invitation.purpose === 'guest') === (user.kind === 'guest')

/** Issue de l'inscription d'une clé d'accès : les codes de secours (vides s'ils ont déjà été délivrés) ou le refus. */
export type PasskeyEnrollment =
  { ok: true; recoveryCodes: string[] } | { ok: false; reason: PasskeyRefusal }

/**
 * Création d'un compte invité ou reprise d'un accès réinitialisé : mot de passe, second facteur
 * (authentificateur ou clé d'accès), codes de secours, puis activation. Chaque étape relit l'état en
 * attente et vérifie que l'invitation est toujours ouverte.
 */
@Injectable()
export class EnrollmentService {
  constructor(
    private readonly invitations: InvitationService,
    private readonly users: UserService,
    private readonly credentials: CredentialRepo,
    private readonly passwords: PasswordService,
    private readonly totp: TotpService,
    private readonly recovery: RecoveryCodeService,
    private readonly passkeys: PasskeyService,
    private readonly sessions: SessionService,
    private readonly pending: PendingService,
    private readonly opener: SessionOpenerService,
    private readonly audit: AuditService,
    private readonly connections: ConnectionService,
  ) {}

  /** Motif de refus du mot de passe, ou `null` s'il convient. */
  checkPassword(password: string): PasswordProblem | null {
    return this.passwords.check(password)
  }

  /**
   * Enregistre le mot de passe et ouvre l'étape d'enrôlement ; renvoie l'identifiant de l'état en attente.
   * Pour une réinitialisation, les anciens seconds facteurs disparaissent avec l'ancien mot de passe, en
   * une transaction, et les sessions et les assistants connectés depuis la pose du lien sont révoqués.
   */
  async setPassword(
    invitation: OpenInvitation,
    password: string,
    origin: RequestOrigin,
  ): Promise<string> {
    const hash = await this.passwords.hash(password)
    if (invitation.purpose === 'reset') {
      await this.credentials.replaceAllForReset(invitation.userId, hash)
      await this.sessions.destroyAll(invitation.userId)
      await this.connections.revokeAll(invitation.userId, {
        actorId: invitation.userId,
        reason: 'reset',
        ip: origin.ip,
      })
    } else {
      await this.credentials.savePasswordHash(invitation.userId, hash)
    }
    const pendingId = await this.pending.create({
      stage: 'enrollment',
      userId: invitation.userId,
      invitationId: invitation.id,
    })
    await this.audit.record({
      actorId: invitation.userId,
      action: 'invitation.password_set',
      targetType: 'invitation',
      targetId: invitation.id,
      ip: origin.ip,
    })

    return pendingId
  }

  /** L'enrôlement en cours, ou `null` : état absent, expiré, d'une autre étape, ou invitation qui n'est plus ouverte. */
  async resolve(pendingId: string | null): Promise<EnrollmentState | null> {
    if (pendingId === null) {
      return null
    }
    const pending = await this.pending.read(pendingId, 'enrollment')
    if (pending === null || pending.invitationId === null) {
      return null
    }
    const invitation = await this.invitations.findOpenById(pending.invitationId)
    const user = invitation === null ? null : await this.users.findSignInById(pending.userId)
    if (
      invitation === null ||
      user === null ||
      user.status !== (invitation.purpose === 'reset' ? 'active' : 'invited') ||
      !kindMatches(invitation, user) ||
      invitation.userId !== user.id
    ) {
      await this.pending.destroy(pendingId)
      return null
    }

    return { pendingId, pending, invitation, user }
  }

  /**
   * Génère un secret TOTP. La confirmation repart de zéro ; les codes de secours ne sont à
   * redélivrer que si aucune clé d'accès n'a déjà été confirmée.
   */
  async startTotp(state: EnrollmentState): Promise<TotpEnrollment> {
    const enrollment = await this.totp.startEnrollment(state.user.id, state.user.email)
    await this.pending.update(state.pendingId, {
      ...state.pending,
      totpConfirmed: false,
      recoveryIssued:
        (await this.passkeys.count(state.user.id)) > 0 && state.pending.recoveryIssued,
    })

    return enrollment
  }

  /** Confirme le code et renvoie les codes de secours (vides s'ils ont déjà été délivrés), ou `null` si le code est faux. */
  async confirmTotp(
    state: EnrollmentState,
    code: string,
    origin: RequestOrigin,
  ): Promise<string[] | null> {
    if (state.pending.totpConfirmed) {
      throw new ConflictException('Authentificateur déjà confirmé.')
    }
    if (!(await this.totp.confirmEnrollment(state.user.id, code))) {
      await this.audit.record({
        actorId: state.user.id,
        action: 'enrollment.totp.failure',
        targetType: 'user',
        targetId: state.user.id,
        ip: origin.ip,
      })
      return null
    }
    const codes = await this.issueRecoveryOnce(state)
    await this.pending.update(state.pendingId, {
      ...state.pending,
      totpConfirmed: true,
      recoveryIssued: true,
    })
    await this.audit.record({
      actorId: state.user.id,
      action: 'enrollment.totp.confirmed',
      targetType: 'user',
      targetId: state.user.id,
      ip: origin.ip,
    })

    return codes
  }

  /** Options d'inscription d'une clé d'accès ; le défi est lié à l'état en attente. */
  passkeyOptions(state: EnrollmentState): Promise<PublicKeyCredentialCreationOptionsJSON> {
    return this.passkeys.beginRegistration('enrollment', state.pendingId, state.user)
  }

  /** Vérifie l'inscription de la clé ; les codes de secours sortent avec le premier facteur confirmé. */
  async confirmPasskey(
    state: EnrollmentState,
    response: RegistrationResponseJSON,
    name: string | undefined,
    origin: RequestOrigin,
  ): Promise<PasskeyEnrollment> {
    const result = await this.passkeys.finishRegistration(
      'enrollment',
      state.pendingId,
      state.user.id,
      response,
      name,
    )
    if (!result.ok) {
      await this.audit.record({
        actorId: state.user.id,
        action: 'enrollment.passkey.failure',
        targetType: 'user',
        targetId: state.user.id,
        data: { reason: result.reason },
        ip: origin.ip,
      })
      return result
    }
    const codes = await this.issueRecoveryOnce(state)
    await this.pending.update(state.pendingId, { ...state.pending, recoveryIssued: true })
    await this.audit.record({
      actorId: state.user.id,
      action: 'enrollment.passkey.confirmed',
      targetType: 'passkey',
      targetId: result.passkey.id,
      data: { userId: state.user.id },
      ip: origin.ip,
    })

    return { ok: true, recoveryCodes: codes }
  }

  /** Active le compte, consomme l'invitation et ouvre la session. */
  async complete(
    response: Response,
    state: EnrollmentState,
    origin: RequestOrigin,
  ): Promise<UserRecord> {
    const secondFactor =
      state.pending.totpConfirmed || (await this.passkeys.count(state.user.id)) > 0
    if (!secondFactor || !state.pending.recoveryIssued) {
      throw new ConflictException('Enrôlement incomplet.')
    }
    if (!(await this.invitations.accept(state.invitation))) {
      await this.pending.destroy(state.pendingId)
      throw new NotFoundException()
    }
    const reset = state.invitation.purpose === 'reset'
    await this.audit.record({
      actorId: state.user.id,
      action: reset ? 'account.reset_completed' : 'account.activated',
      targetType: 'user',
      targetId: state.user.id,
      data: {
        invitationId: state.invitation.id,
        isInstanceAdmin: reset ? state.user.isInstanceAdmin : state.invitation.grantsAdmin,
      },
      ip: origin.ip,
    })
    await this.opener.open(response, state.user.id, state.pendingId, origin)

    return reset
      ? state.user
      : { ...state.user, status: 'active', isInstanceAdmin: state.invitation.grantsAdmin }
  }

  /** Les dix codes de secours, délivrés avec le premier facteur confirmé ; une liste vide ensuite. */
  private async issueRecoveryOnce(state: EnrollmentState): Promise<string[]> {
    return state.pending.recoveryIssued ? [] : this.recovery.issue(state.user.id)
  }
}
