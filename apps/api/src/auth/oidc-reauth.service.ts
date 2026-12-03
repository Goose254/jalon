// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { OidcLinkService } from './oidc-link.service.js'
import { failureEntry, reauthOutcome } from './oidc-outcome.js'
import type { OidcOutcome } from './oidc-outcome.js'
import type { RequestOrigin } from './request-context.js'
import { AuditService } from '../audit/audit.service.js'
import { ExternalIdentityRepo } from '../identity/external-identity.repo.js'
import { OidcExchangeError, OidcProviderService } from '../oidc/oidc-provider.service.js'
import type { OidcFailureReason, OidcLink, OidcTransaction } from '../oidc/oidc.types.js'
import { RecentAuthService } from '../session/recent-auth.service.js'

const PROVIDER = 'gitlab'

/**
 * Retour du fournisseur pour une nouvelle authentification : même transaction et mêmes contrôles que le rattachement
 * (session d'origine, état, code, signature, adresse confirmée), plus deux exigences. L'identité rendue est celle déjà
 * rattachée au compte, aucune autre. L'authentification chez le fournisseur date d'après le départ (`auth_time`) : une
 * session ouverte plus tôt chez lui ne prouve rien. Seul résultat : le marqueur d'authentification récente de la
 * session ; aucune session n'est ouverte ni modifiée, aucune identité rattachée.
 */
@Injectable()
export class OidcReauthService {
  constructor(
    private readonly provider: OidcProviderService,
    private readonly linking: OidcLinkService,
    private readonly identities: ExternalIdentityRepo,
    private readonly recent: RecentAuthService,
    private readonly audit: AuditService,
  ) {}

  async finish(
    link: OidcLink,
    transaction: OidcTransaction,
    query: URLSearchParams,
    sessionId: string | null,
    origin: RequestOrigin,
  ): Promise<OidcOutcome> {
    if (sessionId === null || !(await this.linking.ownsLink(link, sessionId))) {
      return this.refuse('link_session', origin, link.userId)
    }
    let profile
    try {
      profile = await this.provider.identify(query, {
        ...transaction,
        authenticatedAfter: transaction.createdAt,
      })
    } catch (error) {
      return error instanceof OidcExchangeError
        ? this.refuse(error.reason, origin, link.userId, error.providerError)
        : this.refuse('internal_error', origin, link.userId)
    }
    if (!(await this.identities.holds(link.userId, PROVIDER, profile.subject))) {
      return this.refuse('reauth_identity', origin, link.userId)
    }

    await this.recent.mark(sessionId)
    await this.audit.record({
      actorId: link.userId,
      action: 'account.reauthenticated',
      targetType: 'user',
      targetId: link.userId,
      data: { means: 'provider', provider: PROVIDER },
      ip: origin.ip,
    })

    return 'reauthenticated'
  }

  private async refuse(
    reason: OidcFailureReason,
    origin: RequestOrigin,
    userId: string,
    providerError?: string,
  ): Promise<OidcOutcome> {
    await this.audit.record(failureEntry(reason, origin, userId, providerError))

    return reauthOutcome(reason)
  }
}
