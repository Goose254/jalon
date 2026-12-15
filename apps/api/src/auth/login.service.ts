// -- Imports bibliothèques --
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common'
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/server'
import type { Response } from 'express'

// -- Imports internes --
import { AuthThrottleService } from './auth-throttle.service.js'
import type { RequestOrigin } from './request-context.js'
import { SessionOpenerService } from './session-opener.service.js'
import { AuditService } from '../audit/audit.service.js'
import { CredentialRepo } from '../credentials/credential.repo.js'
import { PasskeyService } from '../credentials/passkey.service.js'
import { PasswordService } from '../credentials/password.service.js'
import { RecoveryCodeService } from '../credentials/recovery-code.service.js'
import { TotpService } from '../credentials/totp.service.js'
import { UserService } from '../identity/user.service.js'
import type { SignInAccount, UserRecord } from '../identity/user.types.js'
import { PendingExpiredException } from '../pending/pending-expired.exception.js'
import { PendingService } from '../pending/pending.service.js'
import { GuestSwitchService } from '../settings/guest-switch.service.js'

export type SecondFactor = 'totp' | 'passkey' | 'recovery'

/** Issue du premier facteur : l'état en attente et les seconds facteurs que le compte possède vraiment. */
export type PasswordStep = {
  pendingId: string
  factors: readonly SecondFactor[]
}

/** Les adresses se comparent en minuscules ; la même clé sert au compte connu et à l'inconnu. */
const accountKey = (email: string): string => email.trim().toLowerCase()

/**
 * Connexion locale en deux étapes. Le mot de passe ne donne qu'un état en attente ; seul un second
 * facteur accepté ouvre la session. Tout refus se présente de la même façon (401), qu'il vienne d'une
 * adresse inconnue, d'un mauvais mot de passe, d'un compte pas encore actif ou désactivé.
 */
@Injectable()
export class LoginService {
  constructor(
    private readonly throttle: AuthThrottleService,
    private readonly users: UserService,
    private readonly credentials: CredentialRepo,
    private readonly passwords: PasswordService,
    private readonly totp: TotpService,
    private readonly recovery: RecoveryCodeService,
    private readonly passkeys: PasskeyService,
    private readonly pending: PendingService,
    private readonly opener: SessionOpenerService,
    private readonly audit: AuditService,
    private readonly guestSwitch: GuestSwitchService,
  ) {}

  /** Premier facteur : renvoie l'état en attente et les seconds facteurs du compte, ou lève la 401 générique. */
  async checkPassword(
    email: string,
    password: string,
    origin: RequestOrigin,
  ): Promise<PasswordStep> {
    const account = accountKey(email)
    await this.throttle.passwordStep(origin.ip, account)

    const user = await this.signInAccount(account)
    const hash = user?.status === 'active' ? await this.credentials.findPasswordHash(user.id) : null
    // Un compte absent, pas encore actif ou désactivé paie le même coût qu'un mauvais mot de passe.
    const matches =
      hash === null
        ? await this.passwords.verifyDummy(password)
        : await this.passwords.verify(hash, password)
    const factors = user !== null && matches ? await this.factorsOf(user.id) : []

    if (user === null || !matches || factors.length === 0) {
      await this.throttle.recordFailure(account)
      await this.audit.record({
        actorId: user?.id ?? null,
        action: 'auth.password.failure',
        targetType: user === null ? undefined : 'user',
        targetId: user?.id,
        data: { reason: failureReason(user?.status, hash !== null, matches) },
        ip: origin.ip,
      })
      throw new UnauthorizedException()
    }

    const pendingId = await this.pending.create({ stage: 'login', userId: user.id })
    await this.audit.record({
      actorId: user.id,
      action: 'auth.password.success',
      targetType: 'user',
      targetId: user.id,
      ip: origin.ip,
    })

    return { pendingId, factors }
  }

  /** Second facteur par code (authentificateur ou secours) : ouvre la session, détruit l'état en attente et efface le verrou du compte. */
  completeSecondFactor(
    response: Response,
    pendingId: string,
    factor: 'totp' | 'recovery',
    code: string,
    origin: RequestOrigin,
  ): Promise<void> {
    return this.complete(response, pendingId, factor, origin, (user) =>
      factor === 'totp'
        ? this.totp.verifyLogin(user.id, code)
        : this.recovery.consume(user.id, code),
    )
  }

  /** Options de connexion par clé d'accès ; 400 quand le compte n'en possède aucune. */
  async passkeyOptions(pendingId: string): Promise<PublicKeyCredentialRequestOptionsJSON> {
    const pending = await this.pending.read(pendingId, 'login')
    if (pending === null) {
      throw new PendingExpiredException()
    }
    const options = await this.passkeys.beginAuthentication(pendingId, pending.userId)
    if (options === null) {
      throw new BadRequestException("Aucune clé d'accès enregistrée.")
    }

    return options
  }

  /** Second facteur par clé d'accès ; la clé doit appartenir au compte de l'état en attente. */
  completePasskey(
    response: Response,
    pendingId: string,
    assertion: AuthenticationResponseJSON,
    origin: RequestOrigin,
  ): Promise<void> {
    return this.complete(response, pendingId, 'passkey', origin, (user) =>
      this.passkeys.finishAuthentication(pendingId, user.id, assertion),
    )
  }

  /**
   * Le compte qui se connecte par cette adresse : une personne, ou un invité tant que l'instance en accepte. Un invité
   * quand l'interrupteur est éteint est traité comme une adresse inconnue.
   */
  private async signInAccount(account: string): Promise<SignInAccount | null> {
    const user = await this.users.findSignInByEmail(account)
    if (user?.kind === 'guest' && !(await this.guestSwitch.enabled())) {
      return null
    }

    return user
  }

  /** Seconds facteurs réellement présents : authentificateur confirmé, clés d'accès, codes de secours restants. */
  private async factorsOf(userId: string): Promise<SecondFactor[]> {
    const totp = await this.credentials.findTotp(userId)
    const hasTotp = totp !== null && totp.confirmedAt !== null
    const hasPasskey = (await this.passkeys.count(userId)) > 0
    if (!hasTotp && !hasPasskey) {
      return []
    }
    const hasRecovery = (await this.credentials.listUnusedRecoveryCodes(userId)).length > 0

    return [
      ...(hasTotp ? (['totp'] as const) : []),
      ...(hasPasskey ? (['passkey'] as const) : []),
      ...(hasRecovery ? (['recovery'] as const) : []),
    ]
  }

  private async complete(
    response: Response,
    pendingId: string,
    factor: SecondFactor,
    origin: RequestOrigin,
    check: (user: UserRecord) => Promise<boolean>,
  ): Promise<void> {
    const pending = await this.pending.read(pendingId, 'login')
    if (pending === null) {
      throw new PendingExpiredException()
    }
    await this.throttle.secondFactorAttempt(pendingId)

    const user = await this.users.findSignInById(pending.userId)
    if (user === null || user.status !== 'active') {
      await this.pending.destroy(pendingId)
      throw new UnauthorizedException()
    }
    const accepted = await check(user)
    if (!accepted) {
      await this.throttle.recordFailure(accountKey(user.email))
      await this.audit.record({
        actorId: user.id,
        action: `auth.${factor}.failure`,
        targetType: 'user',
        targetId: user.id,
        ip: origin.ip,
      })
      throw new UnauthorizedException()
    }

    await this.throttle.resetFailures(accountKey(user.email))
    await this.audit.record({
      actorId: user.id,
      action: `auth.${factor}.success`,
      targetType: 'user',
      targetId: user.id,
      ip: origin.ip,
    })
    await this.opener.open(response, user.id, pendingId, origin)
  }
}

/** Motif porté par le journal d'audit seulement ; la réponse reste la même pour tous. */
const failureReason = (status: string | undefined, hasHash: boolean, matches: boolean): string => {
  if (status === undefined) {
    return 'unknown_account'
  }
  if (status !== 'active') {
    return `account_${status}`
  }

  return hasHash && matches ? 'second_factor_not_enrolled' : 'wrong_password'
}
