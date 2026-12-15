// -- Imports bibliothèques --
import { keysValidInScope } from '@jalon/shared'
import { Inject, Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { INVITATION_LIFETIME_MS, RESET_LIFETIME_MS } from './invitation.constants.js'
import { InvitationRepo } from './invitation.repo.js'
import type {
  InvitationInput,
  InvitationRow,
  IssuedInvitation,
  LinkedIdentity,
  OpenInvitation,
} from './invitation.types.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { GrantPolicy } from '../authz/grant-policy.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { generateToken, hashToken, isToken, safeEqual } from '../crypto/token.js'
import { LanguageService } from '../i18n/language.service.js'
import { MailService } from '../mail/mail.service.js'
import { invitationMail, resetMail } from '../mail/mail.templates.js'
import { ConnectionService } from '../oauth/connection.service.js'
import { SessionService } from '../session/session.service.js'
import { GuestSwitchService } from '../settings/guest-switch.service.js'
import { SetupStateService } from '../settings/setup-state.service.js'

const REFUSALS = {
  email_invalid: 'Adresse électronique invalide.',
  user_exists: 'Un compte actif ou désactivé existe déjà pour cette adresse.',
  user_unknown: 'Aucun compte pour cette adresse.',
  user_not_active: 'Seul un compte actif peut être réinitialisé.',
} as const

/** Refus de créer une invitation : le motif est destiné à l'administrateur, jamais à une personne anonyme. */
export class InvitationError extends Error {
  constructor(
    readonly reason: 'email_invalid' | 'user_exists' | 'user_unknown' | 'user_not_active',
  ) {
    super(REFUSALS[reason])
    this.name = 'InvitationError'
  }
}

const emailSchema = z.email().max(254)

/**
 * Invitations à créer un compte. Seule l'empreinte du jeton est conservée ; le jeton ne vit que dans
 * le lien renvoyé à l'appelant et dans le courriel. Une invitation est à usage unique : l'activation
 * du compte la consomme.
 */
@Injectable()
export class InvitationService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly invitations: InvitationRepo,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
    private readonly authz: AuthzService,
    private readonly policy: GrantPolicy,
    private readonly setup: SetupStateService,
    private readonly connections: ConnectionService,
    private readonly languages: LanguageService,
    private readonly guestSwitch: GuestSwitchService,
  ) {}

  /** Crée le compte invité (ou réutilise celui qui l'est déjà), envoie le courriel et renvoie le lien. */
  async create(input: InvitationInput, now: Date = new Date()): Promise<IssuedInvitation> {
    const parsed = emailSchema.safeParse(input.email.trim().toLowerCase())
    if (!parsed.success) {
      throw new InvitationError('email_invalid')
    }
    const email = parsed.data
    const token = generateToken()
    const expiresAt = new Date(now.getTime() + INVITATION_LIFETIME_MS)
    const created = await this.invitations.createFor({
      email,
      displayName: input.displayName?.trim() || email.split('@')[0] || email,
      language: await this.languages.instance(),
      kind: input.kind ?? 'person',
      grantsAdmin: input.grantsAdmin ?? false,
      invitedById: input.invitedById ?? null,
      tokenHash: hashToken(token),
      expiresAt,
    })
    if (created.kind === 'user_exists') {
      throw new InvitationError('user_exists')
    }

    const link = `${this.config.APP_ORIGIN}/invitation/${token}`
    const mailSent = await this.mail.send(
      invitationMail(email, link, expiresAt, await this.mail.context()),
    )
    await this.audit.record({
      actorId: input.invitedById ?? null,
      action: 'invitation.create',
      targetType: 'invitation',
      targetId: created.id,
      data: {
        userId: created.userId,
        grantsAdmin: input.grantsAdmin ?? false,
        kind: input.kind ?? 'person',
        mailSent,
      },
    })

    return { id: created.id, userId: created.userId, link, expiresAt, mailSent }
  }

  /**
   * Pose un lien de réinitialisation (24 heures, usage unique) pour un compte actif et révoque ses
   * sessions et ses assistants connectés. Le mot de passe et les seconds facteurs restent valables jusqu'à l'usage du lien.
   */
  async createReset(
    input: { email: string; requestedById?: string | null },
    now: Date = new Date(),
  ): Promise<IssuedInvitation> {
    const parsed = emailSchema.safeParse(input.email.trim().toLowerCase())
    if (!parsed.success) {
      throw new InvitationError('email_invalid')
    }
    const email = parsed.data
    const token = generateToken()
    const expiresAt = new Date(now.getTime() + RESET_LIFETIME_MS)
    const created = await this.invitations.createReset({
      email,
      invitedById: input.requestedById ?? null,
      tokenHash: hashToken(token),
      expiresAt,
    })
    if (created.kind !== 'created') {
      throw new InvitationError(created.kind)
    }
    const revokedSessions = await this.sessions.destroyAll(created.userId)
    await this.connections.revokeAll(created.userId, {
      actorId: input.requestedById ?? null,
      reason: 'reset',
    })

    const link = `${this.config.APP_ORIGIN}/invitation/${token}`
    const mailSent = await this.mail.send(
      resetMail(email, link, expiresAt, await this.mail.contextFor(created.userId)),
    )
    await this.audit.record({
      actorId: input.requestedById ?? null,
      action: 'invitation.reset_create',
      targetType: 'invitation',
      targetId: created.id,
      data: { userId: created.userId, revokedSessions, mailSent },
    })

    return { id: created.id, userId: created.userId, link, expiresAt, mailSent }
  }

  /** L'invitation ouverte portée par le jeton, ou `null` : inconnu, utilisé, révoqué ou expiré ne se distinguent pas. */
  async findOpenByToken(token: string, now: Date = new Date()): Promise<OpenInvitation | null> {
    if (!isToken(token)) {
      return null
    }
    const hash = hashToken(token)
    const row = await this.invitations.findByTokenHash(hash)

    return row !== null && safeEqual(row.tokenHash, hash) && (await this.usable(row, now))
      ? toOpen(row)
      : null
  }

  /** L'invitation d'un compte invité ouverte pour cette adresse, même sans le jeton ; `null` s'il n'y en a pas. */
  async findOpenByEmail(email: string, now: Date = new Date()): Promise<OpenInvitation | null> {
    const row = await this.invitations.findOpenByEmail(email.trim().toLowerCase(), now)

    return row === null ? null : toOpen(row)
  }

  /** L'invitation ouverte portant cet identifiant, ou `null` ; sert à revalider chaque étape d'un enrôlement. */
  async findOpenById(id: string, now: Date = new Date()): Promise<OpenInvitation | null> {
    const row = await this.invitations.findById(id)

    return row !== null && (await this.usable(row, now)) ? toOpen(row) : null
  }

  /** Ouverte, et pour un invité, seulement tant que l'instance accepte des invités. */
  private async usable(row: InvitationRow, now: Date): Promise<boolean> {
    return isOpen(row, now) && (row.purpose !== 'guest' || (await this.guestSwitch.enabled()))
  }

  /**
   * Remplace le lien d'une invitation dont le compte est encore invité : l'ancien lien est révoqué, un
   * nouveau est renvoyé. `null` si l'invitation est inconnue ; une réinitialisation, une invitation
   * acceptée ou un compte qui n'est plus invité lèvent `user_exists`.
   */
  async renew(
    id: string,
    actorId: string,
    now: Date = new Date(),
  ): Promise<IssuedInvitation | null> {
    const row = await this.invitations.findById(id)
    if (row === null) {
      return null
    }
    if (row.purpose !== 'invite' || row.acceptedAt !== null || row.userStatus !== 'invited') {
      throw new InvitationError('user_exists')
    }
    if (row.grantsAdmin) {
      await this.policy.assertCanGrant({ userId: actorId }, keysValidInScope('instance'))
    }
    const issued = await this.create(
      { email: row.email, grantsAdmin: row.grantsAdmin, invitedById: actorId },
      now,
    )
    await this.audit.record({
      actorId,
      action: 'invitation.renew',
      targetType: 'invitation',
      targetId: issued.id,
      data: { replaced: id },
    })

    return issued
  }

  /** Révoque l'invitation ; faux si elle n'était plus ouverte. */
  async revoke(id: string, actorId: string | null): Promise<boolean> {
    const revoked = await this.invitations.revoke(id)
    if (revoked) {
      await this.audit.record({
        actorId,
        action: 'invitation.revoke',
        targetType: 'invitation',
        targetId: id,
      })
    }

    return revoked
  }

  /**
   * Consomme l'invitation et active le compte ; faux si l'invitation n'est plus ouverte. Avec une
   * identité du fournisseur, elle est rattachée au compte dans le même geste.
   */
  async accept(
    invitation: OpenInvitation,
    now: Date = new Date(),
    identity?: LinkedIdentity,
  ): Promise<boolean> {
    const firstAdministrator =
      invitation.purpose === 'invite' && invitation.grantsAdmin && (await this.setup.isOpen())
    const accepted = await this.invitations.accept(
      invitation.id,
      invitation.userId,
      invitation.purpose,
      invitation.grantsAdmin,
      now,
      identity,
    )
    if (accepted && invitation.purpose === 'invite') {
      await this.authz.accountChanged(invitation.userId)
      if (invitation.grantsAdmin) {
        // L'activation d'un administrateur ferme l'installation, dans la transaction ; ici le processus l'apprend.
        this.setup.noteClosed()
        if (firstAdministrator) {
          await this.audit.record({
            actorId: invitation.userId,
            action: 'setup.completed',
            targetType: 'user',
            targetId: invitation.userId,
          })
        }
      }
    }

    return accepted
  }
}

/** Une invitation (d'une personne ou d'un invité) vise un compte encore invité, une réinitialisation un compte actif. */
const isOpen = (row: InvitationRow, now: Date): boolean =>
  row.acceptedAt === null &&
  row.revokedAt === null &&
  row.expiresAt.getTime() > now.getTime() &&
  row.userStatus === (row.purpose === 'reset' ? 'active' : 'invited')

const toOpen = (row: InvitationRow): OpenInvitation => ({
  id: row.id,
  userId: row.userId,
  email: row.email,
  purpose: row.purpose,
  grantsAdmin: row.grantsAdmin,
  expiresAt: row.expiresAt,
})
