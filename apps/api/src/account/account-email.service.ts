// -- Imports bibliothèques --
import { EMAIL_CHANGE_TTL_MINUTES } from '@jalon/shared'
import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { AccountSecurityService } from './account-security.service.js'
import { EmailChangeRepo } from './email-change.repo.js'
import { AuditService } from '../audit/audit.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { CredentialRepo } from '../credentials/credential.repo.js'
import { generateToken, hashToken, isToken } from '../crypto/token.js'
import { UserProfileRepo } from '../identity/user-profile.repo.js'
import { MailService } from '../mail/mail.service.js'
import { emailChangeConfirmMail, emailChangeNoticeMail } from '../mail/mail.templates.js'
import type { Principal } from '../security/principal.js'
import { SessionService } from '../session/session.service.js'

/** Ce que la page du profil propose pour l'adresse : le changement, ou la raison pour laquelle il n'est pas offert. */
export type EmailChangeAvailability = 'available' | 'mail_unconfigured' | 'no_password'

const MINUTE_MS = 60_000
/** Une demande de plus dans cet intervalle ne renvoie aucun courriel : elle ne sert pas à inonder une boîte. */
const RESEND_GAP_MS = MINUTE_MS

const emailSchema = z.email().max(254)

/**
 * Changement de l'adresse du compte. La demande exige le mot de passe actuel et répond toujours de la même façon, que
 * l'adresse choisie appartienne ou non à un autre compte : dans ce cas le courriel de confirmation n'est simplement
 * jamais envoyé. Les courriels partent sans être attendus, pour que la durée de la réponse ne dise rien non plus.
 * Le changement ne prend effet que quand le lien reçu à la nouvelle adresse est ouvert par la personne connectée.
 */
@Injectable()
export class AccountEmailService {
  private readonly logger = new Logger(AccountEmailService.name)

  constructor(
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly security: AccountSecurityService,
    private readonly changes: EmailChangeRepo,
    private readonly profiles: UserProfileRepo,
    private readonly credentials: CredentialRepo,
    private readonly mail: MailService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async availability(principal: Principal): Promise<EmailChangeAvailability> {
    if ((await this.credentials.findPasswordHash(principal.userId)) === null) {
      return 'no_password'
    }

    return (await this.mail.isConfigured()) ? 'available' : 'mail_unconfigured'
  }

  /** Demande le changement ; ne dit jamais si l'adresse existe déjà. */
  async request(
    principal: Principal,
    currentPassword: string,
    requested: string,
    ip: string | null,
    now: Date = new Date(),
  ): Promise<void> {
    const user = await this.security.confirmPassword(principal, currentPassword, ip)
    if (!(await this.mail.isConfigured())) {
      throw new ConflictException({
        statusCode: 409,
        message: "Aucun serveur de courrier n'est réglé.",
        reason: 'mail_unconfigured',
      })
    }
    const parsed = emailSchema.safeParse(requested)
    if (!parsed.success) {
      throw new ConflictException({ statusCode: 409, message: 'Adresse refusée.' })
    }
    const newEmail = parsed.data
    const token = generateToken()
    const expiresAt = new Date(now.getTime() + EMAIL_CHANGE_TTL_MINUTES * MINUTE_MS)
    // Même travail que l'adresse soit libre ou prise : la demande est écrite, seul le courriel de confirmation change.
    const recent = await this.changes.latestCreatedAt(user.id)
    const throttled = recent !== null && now.getTime() - recent.getTime() < RESEND_GAP_MS
    const taken = newEmail === user.email || (await this.profiles.emailExists(newEmail))
    if (!throttled) {
      await this.changes.replace(user.id, newEmail, hashToken(token), expiresAt)
    }
    await this.audit.record({
      actorId: user.id,
      action: 'account.email.change_requested',
      targetType: 'user',
      targetId: user.id,
      ip,
    })
    if (!throttled) {
      const context = await this.mail.contextFor(user.id)
      this.dispatch(emailChangeNoticeMail(user.email, newEmail, context))
      if (!taken) {
        const link = `${this.config.APP_ORIGIN}/compte/profil#confirmer-courriel=${token}`
        this.dispatch(emailChangeConfirmMail(newEmail, link, expiresAt, context))
      }
    }
  }

  /**
   * Applique le changement quand le jeton est celui d'une demande de la personne connectée, encore valable et jamais
   * utilisée. Toute autre issue est la même réponse inconnue. Les autres sessions et les assistants sont révoqués :
   * l'adresse est un identifiant du compte.
   */
  async confirm(
    principal: Principal,
    token: string,
    ip: string | null,
    now: Date = new Date(),
  ): Promise<void> {
    if (!isToken(token)) {
      throw new NotFoundException()
    }
    const pending = await this.changes.findByHash(hashToken(token))
    if (
      pending === null ||
      pending.userId !== principal.userId ||
      pending.expiresAt.getTime() <= now.getTime() ||
      !(await this.changes.consume(pending.id))
    ) {
      throw new NotFoundException()
    }
    if ((await this.profiles.applyEmail(principal.userId, pending.newEmail)) !== 'changed') {
      throw new NotFoundException()
    }
    const revokedSessions = await this.sessions.destroyOthers(principal.userId, principal.sessionId)
    const revokedAssistants = await this.security.revokeAssistants(principal, 'email_changed', ip)
    await this.audit.record({
      actorId: principal.userId,
      action: 'account.email.changed',
      targetType: 'user',
      targetId: principal.userId,
      data: { revokedSessions, revokedAssistants },
      ip,
    })
  }

  private dispatch(content: Parameters<MailService['send']>[0]): void {
    void this.mail.send(content).catch((): void => {
      this.logger.error("Courriel de changement d'adresse impossible.")
    })
  }
}
