// -- Imports bibliothèques --
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'

// -- Imports internes --
import { AuditService } from '../audit/audit.service.js'
import { AuthThrottleService } from '../auth/auth-throttle.service.js'
import { CredentialSummaryService } from '../credentials/credential-summary.service.js'
import { CredentialRepo } from '../credentials/credential.repo.js'
import type { CredentialSummary, PasswordProblem } from '../credentials/credential.types.js'
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PasswordService,
} from '../credentials/password.service.js'
import { RecoveryCodeService } from '../credentials/recovery-code.service.js'
import { TotpService } from '../credentials/totp.service.js'
import type { TotpEnrollment } from '../credentials/totp.service.js'
import { ExternalIdentityRepo } from '../identity/external-identity.repo.js'
import { UserService } from '../identity/user.service.js'
import type { UserRecord } from '../identity/user.types.js'
import { ConnectionService } from '../oauth/connection.service.js'
import type { RevokeReason } from '../oauth/oauth.types.js'
import { OidcProviderService } from '../oidc/oidc-provider.service.js'
import type { Principal } from '../security/principal.js'
import { RecentAuthService } from '../session/recent-auth.service.js'
import { SessionService } from '../session/session.service.js'
import type { SignInMethod } from '../session/session.types.js'

/** Règles des mots de passe de l'instance, que la page affiche pendant la saisie. */
export type PasswordPolicy = { minLength: number; maxLength: number }

/** Comment ce compte peut se connecter aujourd'hui : avec son mot de passe, avec le fournisseur d'identité, ou les deux. */
export type SignInMethods = { password: boolean; provider: boolean }

export type SecuritySummary = CredentialSummary & {
  signInMethod: SignInMethod
  signInMethods: SignInMethods
  passwordPolicy: PasswordPolicy
  /** Fin de validité de l'authentification récente de la session (ISO), ou `null` quand elle n'en a pas. */
  recentAuthUntil: string | null
}

/** Ce qui a prouvé la présence de la personne : son mot de passe, ou un passage récent chez le fournisseur. */
export type ReauthMeans = 'password' | 'provider'

/**
 * Identifiants du compte connecté. Chaque changement sensible exige une authentification récente, par l'un de deux
 * moyens : le mot de passe actuel, compté par les mêmes limites que l'étape du mot de passe de la connexion (ces
 * routes ne servent pas à le deviner), ou le marqueur que pose un passage récent chez le fournisseur d'identité
 * (`RecentAuthService`), consommé par le changement. Un compte sans mot de passe en définit un par le second moyen.
 * Changer le mot de passe, remplacer ou retirer l'authentificateur déconnecte aussi les assistants : ce sont les
 * gestes d'une personne qui reprend la main sur son compte, et un accès obtenu avant eux ne doit pas leur survivre.
 */
@Injectable()
export class AccountSecurityService {
  constructor(
    private readonly users: UserService,
    private readonly credentials: CredentialRepo,
    private readonly summaries: CredentialSummaryService,
    private readonly passwords: PasswordService,
    private readonly totp: TotpService,
    private readonly recovery: RecoveryCodeService,
    private readonly sessions: SessionService,
    private readonly throttle: AuthThrottleService,
    private readonly audit: AuditService,
    private readonly assistants: ConnectionService,
    private readonly recent: RecentAuthService,
    private readonly identities: ExternalIdentityRepo,
    private readonly provider: OidcProviderService,
  ) {}

  async summary(principal: Principal): Promise<SecuritySummary> {
    const [factors, session, linked, offered, until] = await Promise.all([
      this.summaries.of(principal.userId),
      this.sessions.read(principal.sessionId),
      this.identities.findOf(principal.userId, 'gitlab'),
      this.provider.isEnabled(),
      this.recent.until(principal.sessionId),
    ])
    if (session === null) {
      throw new UnauthorizedException()
    }

    return {
      signInMethod: session.method,
      signInMethods: { password: factors.passwordSet, provider: linked !== null && offered },
      recentAuthUntil: until === null ? null : new Date(until).toISOString(),
      passwordPolicy: { minLength: PASSWORD_MIN_LENGTH, maxLength: PASSWORD_MAX_LENGTH },
      ...factors,
    }
  }

  /**
   * Remplace le mot de passe, ou en définit un pour un compte qui n'en a pas ; révoque les autres sessions et garde
   * la session courante. Sans mot de passe actuel, la règle du nouveau est contrôlée avant que le marqueur soit consommé :
   * une faute de frappe ne coûte pas un nouveau passage chez le fournisseur.
   */
  async changePassword(
    principal: Principal,
    current: string | undefined,
    next: string,
    ip: string | null,
  ): Promise<void> {
    const problem = this.passwords.check(next)
    if (problem !== null && !isGiven(current)) {
      throw this.refusedPassword(problem)
    }
    const { means } = await this.confirm(principal, current, ip)
    if (problem !== null) {
      throw this.refusedPassword(problem)
    }
    const existed = (await this.credentials.findPasswordHash(principal.userId)) !== null
    await this.credentials.savePasswordHash(principal.userId, await this.passwords.hash(next))
    const revokedSessions = await this.sessions.destroyOthers(principal.userId, principal.sessionId)
    const revokedAssistants = await this.revokeAssistants(principal, 'password_changed', ip)
    await this.record(
      principal,
      existed ? 'account.password.changed' : 'account.password.set',
      ip,
      {
        via: means,
        revokedSessions,
        revokedAssistants,
      },
    )
  }

  private refusedPassword(reason: PasswordProblem): BadRequestException {
    return new BadRequestException({ statusCode: 400, message: 'Mot de passe refusé.', reason })
  }

  /** Révoque les connexions d'assistants de la personne, chacune journalisée avec le motif ; rend leur nombre. */
  revokeAssistants(principal: Principal, reason: RevokeReason, ip: string | null): Promise<number> {
    return this.assistants.revokeAll(principal.userId, { actorId: principal.userId, reason, ip })
  }

  /** Nouveau secret d'authentificateur ; l'actuel reste valable jusqu'à la confirmation. */
  async startTotp(
    principal: Principal,
    current: string | undefined,
    ip: string | null,
  ): Promise<TotpEnrollment> {
    const { user } = await this.confirm(principal, current, ip, { keep: true })

    return this.totp.startReplacement(principal.sessionId, user.email)
  }

  /** Le marqueur n'est consommé qu'une fois le code accepté : un code mal saisi ne coûte pas une nouvelle confirmation. */
  async confirmTotp(
    principal: Principal,
    current: string | undefined,
    code: string,
    ip: string | null,
  ): Promise<void> {
    const { means } = await this.confirm(principal, current, ip, { keep: true })
    if (!(await this.totp.confirmReplacement(principal.userId, principal.sessionId, code))) {
      throw new BadRequestException({ statusCode: 400, message: 'Code invalide.' })
    }
    await this.finishRecent(principal)
    const revokedAssistants = await this.revokeAssistants(principal, 'totp_replaced', ip)
    await this.record(principal, 'account.totp.replaced', ip, { via: means, revokedAssistants })
  }

  async removeTotp(
    principal: Principal,
    current: string | undefined,
    ip: string | null,
  ): Promise<void> {
    const { means } = await this.confirm(principal, current, ip)
    const outcome = await this.credentials.removeTotp(principal.userId)
    if (outcome === 'not_found') {
      throw new NotFoundException()
    }
    if (outcome === 'last_factor') {
      throw new ConflictException({
        statusCode: 409,
        message: 'Le dernier second facteur ne peut pas être retiré.',
      })
    }
    const revokedAssistants = await this.revokeAssistants(principal, 'totp_removed', ip)
    await this.record(principal, 'account.totp.removed', ip, { via: means, revokedAssistants })
  }

  /** Dix nouveaux codes de secours, en clair pour cette seule réponse ; les anciens ne valent plus. */
  async regenerateRecoveryCodes(
    principal: Principal,
    current: string | undefined,
    ip: string | null,
  ): Promise<string[]> {
    const { means } = await this.confirm(principal, current, ip)
    const codes = await this.recovery.issue(principal.userId)
    await this.record(principal, 'account.recovery.regenerated', ip, { via: means })

    return codes
  }

  /**
   * L'authentification récente exigée de tout changement d'identifiant, y compris des clés d'accès : le mot de passe
   * actuel s'il est donné, sinon le marqueur de la session (428 `recent_auth_required` quand il manque ou a expiré ;
   * un 403 sans motif reste le mot de passe refusé).
   * `keep` lit le marqueur sans le consommer, pour la première étape d'un geste en deux temps.
   */
  async confirm(
    principal: Principal,
    current: string | undefined,
    ip: string | null,
    options: { keep?: boolean } = {},
  ): Promise<{ user: UserRecord; means: ReauthMeans }> {
    const user = await this.users.findSignInById(principal.userId)
    if (user === null) {
      throw new UnauthorizedException()
    }
    if (!isGiven(current)) {
      const valid =
        options.keep === true
          ? (await this.recent.until(principal.sessionId)) !== null
          : await this.recent.consume(principal.sessionId)
      if (!valid) {
        throw new HttpException(
          {
            statusCode: HttpStatus.PRECONDITION_REQUIRED,
            message: 'Une confirmation récente est nécessaire.',
            reason: 'recent_auth_required',
          },
          HttpStatus.PRECONDITION_REQUIRED,
        )
      }

      return { user, means: 'provider' }
    }
    await this.confirmPassword(principal, current, ip)

    return { user, means: 'password' }
  }

  /** Le mot de passe actuel seul, pour les gestes qui n'acceptent pas le marqueur (l'adresse de courrier, l'association). */
  async confirmPassword(
    principal: Principal,
    current: string,
    ip: string | null,
  ): Promise<UserRecord> {
    const user = await this.users.findSignInById(principal.userId)
    if (user === null) {
      throw new UnauthorizedException()
    }
    const hash = await this.credentials.findPasswordHash(user.id)
    if (hash === null) {
      throw new ConflictException({
        statusCode: 409,
        message: "Ce compte n'a pas de mot de passe.",
        reason: 'no_password',
      })
    }
    await this.throttle.passwordStep(ip, user.email)
    if (!(await this.passwords.verify(hash, current))) {
      await this.throttle.recordFailure(user.email)
      await this.record(principal, 'account.password.failure', ip, { reason: 'wrong_current' })
      throw new ForbiddenException()
    }

    return user
  }

  /** Clôt un geste en deux temps réussi : le marqueur est détruit ; vrai quand il était là, donc quand c'est lui qui a servi. */
  finishRecent(principal: Principal): Promise<boolean> {
    return this.recent.consume(principal.sessionId)
  }

  private record(
    principal: Principal,
    action: string,
    ip: string | null,
    data?: Record<string, string | number>,
  ): Promise<void> {
    return this.audit.record({
      actorId: principal.userId,
      action,
      targetType: 'user',
      targetId: principal.userId,
      data,
      ip,
    })
  }
}

/** Vrai quand un mot de passe actuel a été fourni (une chaîne vide compte pour absente). */
const isGiven = (current: string | undefined): current is string =>
  current !== undefined && current !== ''
