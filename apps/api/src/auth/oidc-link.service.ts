// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { failureEntry, linkOutcome } from './oidc-outcome.js'
import type { OidcOutcome } from './oidc-outcome.js'
import type { RequestOrigin } from './request-context.js'
import { AuditService } from '../audit/audit.service.js'
import { safeEqual } from '../crypto/token.js'
import { ExternalIdentityRepo } from '../identity/external-identity.repo.js'
import { UserService } from '../identity/user.service.js'
import { OidcExchangeError, OidcProviderService } from '../oidc/oidc-provider.service.js'
import type { OidcFailureReason, OidcLink, OidcTransaction } from '../oidc/oidc.types.js'
import { SessionService, sessionRefOf } from '../session/session.service.js'

const PROVIDER = 'gitlab'

/**
 * Retour du fournisseur pour un rattachement : la transaction appartient à la session qui l'a lancée, et le
 * retour est refusé avant tout échange de code quand le cookie de session manque, a changé ou désigne un autre
 * compte. L'identité vérifiée (adresse confirmée) est rattachée au compte connecté, dont l'adresse n'a pas à
 * coïncider : la personne a prouvé les deux côtés. Aucune session n'est ouverte ni modifiée ici.
 */
@Injectable()
export class OidcLinkService {
  constructor(
    private readonly provider: OidcProviderService,
    private readonly identities: ExternalIdentityRepo,
    private readonly sessions: SessionService,
    private readonly users: UserService,
    private readonly audit: AuditService,
  ) {}

  async finish(
    link: OidcLink,
    transaction: OidcTransaction,
    query: URLSearchParams,
    sessionId: string | null,
    origin: RequestOrigin,
  ): Promise<OidcOutcome> {
    if (!(await this.sameSession(link, sessionId))) {
      return this.refuse('link_session', origin, link.userId)
    }
    let profile
    try {
      profile = await this.provider.identify(query, transaction)
    } catch (error) {
      return error instanceof OidcExchangeError
        ? this.refuse(error.reason, origin, link.userId, error.providerError)
        : this.refuse('internal_error', origin, link.userId)
    }

    const result = await this.identities.link(
      link.userId,
      PROVIDER,
      profile.subject,
      profile.username,
    )
    if (result !== 'linked') {
      return this.refuse(
        result === 'taken'
          ? 'identity_taken'
          : result === 'already_linked'
            ? 'identity_already_linked'
            : 'link_session',
        origin,
        link.userId,
      )
    }
    const account = await this.users.findById(link.userId)
    await this.audit.record({
      actorId: link.userId,
      action: 'account.identity_linked',
      targetType: 'user',
      targetId: link.userId,
      data: {
        provider: PROVIDER,
        providerEmail: profile.email,
        accountEmail: account?.email ?? null,
      },
      ip: origin.ip,
    })

    return 'linked'
  }

  /** Le cookie de session présent est celui de la session qui a lancé le rattachement, et elle vit encore. */
  private async sameSession(link: OidcLink, sessionId: string | null): Promise<boolean> {
    if (sessionId === null || !safeEqual(sessionRefOf(sessionId), link.sessionRef)) {
      return false
    }
    const session = await this.sessions.read(sessionId)

    return session !== null && session.userId === link.userId
  }

  private async refuse(
    reason: OidcFailureReason,
    origin: RequestOrigin,
    userId: string,
    providerError?: string,
  ): Promise<OidcOutcome> {
    await this.audit.record(failureEntry(reason, origin, userId, providerError))

    return linkOutcome(reason)
  }
}
