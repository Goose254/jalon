// -- Imports bibliothèques --
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'

// -- Imports internes --
import { AuditService } from '../audit/audit.service.js'
import { AuthThrottleService } from '../auth/auth-throttle.service.js'
import { CredentialSummaryService } from '../credentials/credential-summary.service.js'
import { CredentialRepo } from '../credentials/credential.repo.js'
import type { CredentialSummary } from '../credentials/credential.types.js'
import { PasswordService } from '../credentials/password.service.js'
import { RecoveryCodeService } from '../credentials/recovery-code.service.js'
import { TotpService } from '../credentials/totp.service.js'
import type { TotpEnrollment } from '../credentials/totp.service.js'
import { UserService } from '../identity/user.service.js'
import type { UserRecord } from '../identity/user.types.js'
import type { Principal } from '../security/principal.js'
import { SessionService } from '../session/session.service.js'
import type { SignInMethod } from '../session/session.types.js'

export type SecuritySummary = CredentialSummary & { signInMethod: SignInMethod }

/**
 * Identifiants du compte connecté. Chaque changement exige le mot de passe actuel, compté par les mêmes
 * limites que l'étape du mot de passe de la connexion : ces routes ne servent pas à le deviner. Un compte
 * sans mot de passe (connexion par le fournisseur d'identité) n'a rien à changer ici : 409.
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
  ) {}

  async summary(principal: Principal): Promise<SecuritySummary> {
    const [factors, session] = await Promise.all([
      this.summaries.of(principal.userId),
      this.sessions.read(principal.sessionId),
    ])
    if (session === null) {
      throw new UnauthorizedException()
    }

    return { signInMethod: session.method, ...factors }
  }

  /** Remplace le mot de passe, révoque les autres sessions et garde la session courante. */
  async changePassword(
    principal: Principal,
    current: string,
    next: string,
    ip: string | null,
  ): Promise<void> {
    await this.confirmPassword(principal, current, ip)
    const problem = this.passwords.check(next)
    if (problem !== null) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Mot de passe refusé.',
        reason: problem,
      })
    }
    await this.credentials.savePasswordHash(principal.userId, await this.passwords.hash(next))
    const revokedSessions = await this.sessions.destroyOthers(principal.userId, principal.sessionId)
    await this.record(principal, 'account.password.changed', ip, { revokedSessions })
  }

  /** Nouveau secret d'authentificateur ; l'actuel reste valable jusqu'à la confirmation. */
  async startTotp(
    principal: Principal,
    current: string,
    ip: string | null,
  ): Promise<TotpEnrollment> {
    const user = await this.confirmPassword(principal, current, ip)

    return this.totp.startReplacement(principal.sessionId, user.email)
  }

  async confirmTotp(
    principal: Principal,
    current: string,
    code: string,
    ip: string | null,
  ): Promise<void> {
    await this.confirmPassword(principal, current, ip)
    if (!(await this.totp.confirmReplacement(principal.userId, principal.sessionId, code))) {
      throw new BadRequestException({ statusCode: 400, message: 'Code invalide.' })
    }
    await this.record(principal, 'account.totp.replaced', ip)
  }

  async removeTotp(principal: Principal, current: string, ip: string | null): Promise<void> {
    await this.confirmPassword(principal, current, ip)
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
    await this.record(principal, 'account.totp.removed', ip)
  }

  /** Dix nouveaux codes de secours, en clair pour cette seule réponse ; les anciens ne valent plus. */
  async regenerateRecoveryCodes(
    principal: Principal,
    current: string,
    ip: string | null,
  ): Promise<string[]> {
    await this.confirmPassword(principal, current, ip)
    const codes = await this.recovery.issue(principal.userId)
    await this.record(principal, 'account.recovery.regenerated', ip)

    return codes
  }

  /** Le mot de passe actuel, exigé de tout changement d'identifiant, y compris des clés d'accès. */
  async confirmPassword(
    principal: Principal,
    current: string,
    ip: string | null,
  ): Promise<UserRecord> {
    const user = await this.users.findById(principal.userId)
    if (user === null) {
      throw new UnauthorizedException()
    }
    const hash = await this.credentials.findPasswordHash(user.id)
    if (hash === null) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Ce compte se connecte par un fournisseur externe.',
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
