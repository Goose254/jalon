// -- Imports bibliothèques --
import { Injectable, Logger } from '@nestjs/common'
import type { Response } from 'express'

// -- Imports internes --
import { OidcAdmissionService } from './oidc-admission.service.js'
import type { RequestOrigin } from './request-context.js'
import { SessionOpenerService } from './session-opener.service.js'
import { AuditService } from '../audit/audit.service.js'
import { generateToken, safeEqual } from '../crypto/token.js'
import { OidcExchangeError, OidcProviderService } from '../oidc/oidc-provider.service.js'
import { OidcTransactionService, pkceChallenge } from '../oidc/oidc-transaction.service.js'
import type { OidcFailureReason } from '../oidc/oidc.types.js'

/** Issue d'un retour du fournisseur, traduite en chemin de l'application par le contrôleur. */
export type OidcOutcome = 'success' | 'request' | 'refused'

/** Départ prêt : l'URL du fournisseur et l'identifiant de transaction pour le cookie. */
export type OidcStart = { url: URL; transactionId: string }

/**
 * Connexion par le fournisseur d'identité : le départ crée la transaction (état, nonce, vérificateur
 * PKCE, invitation éventuelle), le retour la consomme avant toute autre chose puis échange le code.
 * Tous les refus ont la même issue pour le navigateur ; le motif va seulement au journal d'audit, sans
 * jeton, code, état ni nonce.
 */
@Injectable()
export class OidcLoginService {
  private readonly logger = new Logger(OidcLoginService.name)

  constructor(
    private readonly provider: OidcProviderService,
    private readonly transactions: OidcTransactionService,
    private readonly admission: OidcAdmissionService,
    private readonly opener: SessionOpenerService,
    private readonly audit: AuditService,
  ) {}

  /** Crée la transaction et l'URL d'autorisation ; `null` quand le fournisseur ne répond pas (journalisé). */
  async start(invitationToken: string | null, origin: RequestOrigin): Promise<OidcStart | null> {
    const state = generateToken()
    const nonce = generateToken()
    const codeVerifier = generateToken()
    try {
      const url = await this.provider.authorizationUrl({
        state,
        nonce,
        codeChallenge: pkceChallenge(codeVerifier),
      })
      const transactionId = await this.transactions.create({
        state,
        nonce,
        codeVerifier,
        invitationToken,
      })

      return { url, transactionId }
    } catch (error) {
      await this.failure(
        error instanceof OidcExchangeError ? error.reason : 'internal_error',
        origin,
      )

      return null
    }
  }

  /** Traite le retour du fournisseur ; ne lève jamais, et n'ouvre la session que pour une identité admise. */
  async finish(
    response: Response,
    query: URLSearchParams,
    transactionId: string | null,
    origin: RequestOrigin,
  ): Promise<OidcOutcome> {
    try {
      return await this.complete(response, query, transactionId, origin)
    } catch (error) {
      this.logger.error(error instanceof Error ? error.name : 'erreur inattendue')
      await this.failure('internal_error', origin).catch(() => undefined)

      return 'refused'
    }
  }

  private async complete(
    response: Response,
    query: URLSearchParams,
    transactionId: string | null,
    origin: RequestOrigin,
  ): Promise<OidcOutcome> {
    if (transactionId === null) {
      return this.refuse('no_transaction', origin)
    }
    // Détruite avant tout le reste : un retour rejoué ne retrouve plus rien.
    const transaction = await this.transactions.consume(transactionId)
    if (transaction === null) {
      return this.refuse('transaction_expired', origin)
    }
    const state = query.get('state')
    if (state === null || !safeEqual(state, transaction.state)) {
      return this.refuse('state_mismatch', origin)
    }

    let profile
    try {
      profile = await this.provider.identify(query, transaction)
    } catch (error) {
      return this.refuse(
        error instanceof OidcExchangeError ? error.reason : 'internal_error',
        origin,
      )
    }

    const admission = await this.admission.admit(profile, transaction.invitationToken)
    if (admission.kind === 'refused') {
      return this.refuse(admission.reason, origin, admission.userId)
    }
    if (admission.kind === 'request') {
      await this.audit.record({
        actorId: null,
        action: 'auth.oidc.access_request',
        targetType: 'access_request',
        targetId: admission.requestId,
        data: { repeated: admission.repeated },
        ip: origin.ip,
      })

      return 'request'
    }

    await this.opener.open(response, admission.userId, transactionId, origin, 'gitlab')
    await this.audit.record({
      actorId: admission.userId,
      action: 'auth.oidc.success',
      targetType: 'user',
      targetId: admission.userId,
      data: { via: admission.via },
      ip: origin.ip,
    })

    return 'success'
  }

  private async refuse(
    reason: OidcFailureReason,
    origin: RequestOrigin,
    userId?: string,
  ): Promise<OidcOutcome> {
    await this.failure(reason, origin, userId)

    return 'refused'
  }

  private failure(
    reason: OidcFailureReason,
    origin: RequestOrigin,
    userId?: string,
  ): Promise<void> {
    return this.audit.record({
      actorId: userId ?? null,
      action: 'auth.oidc.failure',
      targetType: userId === undefined ? undefined : 'user',
      targetId: userId,
      data: { reason },
      ip: origin.ip,
    })
  }
}
