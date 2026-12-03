// -- Imports bibliothèques --
import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'

// -- Imports internes --
import { AccountSecurityService } from './account-security.service.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthThrottleService } from '../auth/auth-throttle.service.js'
import { OidcLoginService } from '../auth/oidc-login.service.js'
import type { OidcStart } from '../auth/oidc-login.service.js'
import type { RequestOrigin } from '../auth/request-context.js'
import { CredentialSummaryService } from '../credentials/credential-summary.service.js'
import { ExternalIdentityRepo } from '../identity/external-identity.repo.js'
import { OidcProviderService } from '../oidc/oidc-provider.service.js'
import type { Principal } from '../security/principal.js'
import { sessionRefOf } from '../session/session.service.js'

const PROVIDER = 'gitlab'

/** L'identité du fournisseur rattachée au compte, telle que la page du compte l'affiche. */
export type LinkedIdentityView = {
  provider: typeof PROVIDER
  username: string
  linkedAt: Date
}

/**
 * Rattachement du compte connecté à son identité chez le fournisseur. Le départ comme le détachement
 * exigent le mot de passe actuel, comme tout changement d'identifiant ; le retour du fournisseur est traité
 * par la route publique du retour, qui retrouve ici la transaction liée à la session.
 */
@Injectable()
export class AccountIdentityService {
  constructor(
    private readonly provider: OidcProviderService,
    private readonly login: OidcLoginService,
    private readonly identities: ExternalIdentityRepo,
    private readonly security: AccountSecurityService,
    private readonly summaries: CredentialSummaryService,
    private readonly throttle: AuthThrottleService,
    private readonly audit: AuditService,
  ) {}

  /** L'identité rattachée au compte, ou `null`. */
  async current(principal: Principal): Promise<LinkedIdentityView | null> {
    const identity = await this.identities.findOf(principal.userId, PROVIDER)

    return identity === null
      ? null
      : { provider: PROVIDER, username: identity.username, linkedAt: identity.createdAt }
  }

  /** Départ du rattachement : transaction liée à la session, URL du fournisseur ; 409 quand le compte est déjà rattaché. */
  async start(principal: Principal, password: string, origin: RequestOrigin): Promise<OidcStart> {
    if (!(await this.provider.isEnabled())) {
      throw new NotFoundException()
    }
    await this.throttle.oidcRoute(origin.ip)
    await this.security.confirmPassword(principal, password, origin.ip)
    if ((await this.identities.findOf(principal.userId, PROVIDER)) !== null) {
      throw this.conflict('Ce compte est déjà associé à un fournisseur.')
    }
    const started = await this.login.start(null, origin, {
      userId: principal.userId,
      sessionRef: sessionRefOf(principal.sessionId),
      purpose: 'link',
    })
    if (started === null) {
      throw new ServiceUnavailableException()
    }

    return started
  }

  /**
   * Départ d'une nouvelle authentification : la transaction, liée à la session, demande au fournisseur d'authentifier
   * la personne de nouveau. Seule l'identité déjà rattachée au compte peut la conclure, donc sans rattachement : 409.
   */
  async startReauth(principal: Principal, origin: RequestOrigin): Promise<OidcStart> {
    if (!(await this.provider.isEnabled())) {
      throw new NotFoundException()
    }
    await this.throttle.oidcRoute(origin.ip)
    if ((await this.identities.findOf(principal.userId, PROVIDER)) === null) {
      throw this.conflict("Ce compte n'est associé à aucun fournisseur.")
    }
    const started = await this.login.start(null, origin, {
      userId: principal.userId,
      sessionRef: sessionRefOf(principal.sessionId),
      purpose: 'reauth',
    })
    if (started === null) {
      throw new ServiceUnavailableException()
    }

    return started
  }

  /** Détache l'identité, sauf si le compte n'aurait plus aucun moyen de se connecter. */
  async unlink(
    principal: Principal,
    password: string | undefined,
    ip: string | null,
  ): Promise<void> {
    const { means } = await this.security.confirm(principal, password, ip)
    if ((await this.identities.findOf(principal.userId, PROVIDER)) === null) {
      throw new NotFoundException()
    }
    // La connexion locale exige le mot de passe et un second facteur : sans les deux, le fournisseur est le seul accès.
    const factors = await this.summaries.of(principal.userId)
    if (!factors.passwordSet || (!factors.totpEnrolled && factors.passkeyCount === 0)) {
      throw this.conflict("Le compte n'aurait plus aucun moyen de se connecter.")
    }
    if (!(await this.identities.unlink(principal.userId, PROVIDER))) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: principal.userId,
      action: 'account.identity_unlinked',
      targetType: 'user',
      targetId: principal.userId,
      data: { provider: PROVIDER, via: means },
      ip,
    })
  }

  private conflict(message: string): ConflictException {
    return new ConflictException({ statusCode: 409, message })
  }
}
